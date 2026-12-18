import { type NestExpressApplication } from "@nestjs/platform-express";
import { exampleMedia, transcribe, upload } from "./media";
import { Attachment, mediaSamples } from "../shared";
import "./env";
import "reflect-metadata";
import {
  Body,
  Controller,
  Get,
  Post,
  BadRequestException,
  Headers,
  ForbiddenException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Module } from "@nestjs/common";
import { z } from "zod";
import { database } from "./db";
import { Sheet, Issue, Field, kinds, normalize, problem } from "../shared";
import { review, clean, detailsSchema } from "./review";
import { extract } from "./extract";
import { CanActivate, ExecutionContext, UseGuards } from "@nestjs/common";
import { randomUUID, createHmac, randomBytes } from "node:crypto";
const secret = randomBytes(32);
let db: Awaited<ReturnType<typeof database>>;
const pass = process.env.STAFF_PASSWORD || "register-demo";
const session = createHmac("sha256", secret).update(pass).digest("hex");
class StaffOnly implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    return ctx.switchToHttp().getRequest().headers["x-session"] === session;
  }
}
@Controller()
class Api {
  @Post("login") login(@Body("password") password: string) {
    if (password !== pass)
      throw new ForbiddenException("Incorrect staff password.");
    return { session };
  }
  @UseGuards(StaffOnly)
  @Get("records")
  async list() {
    return db.query(
      "SELECT id,plot,kind,summary,reference,details,created_at FROM filings ORDER BY created_at DESC",
    );
  }
  @Get("health") health() {
    return { ok: true };
  }
  private pending = new Map<string, Sheet>();
  @UseGuards(StaffOnly)
  @Get("inbox")
  inbox() {
    return Array.from(this.pending.values());
  }
  @Post("thread") thread(@Body("token") token: string) {
    const sheet = this.pending.get(token);
    if (!sheet) return { closed: true };
    const i = sheet.issues.find((i) => i.question && !i.filed);
    return {
      question: i?.question,
      missing: i?.missing,
      version: i?.version,
      issue: i?.id,
    };
  }
  private async refresh(sheet: Sheet, plot: string) {
    const updated = await Promise.all(
      sheet.issues.map((i) =>
        i.filed ? i : review(db, plot, { ...i, version: i.version + 1 }),
      ),
    );
    sheet.plot = plot;
    sheet.issues = updated;
  }
  @Post("reply") async reply(
    @Body()
    body: {
      token: string;
      reference: string;
      issue?: string;
      version?: number;
    },
  ) {
    const sheet = this.pending.get(body?.token);
    const i = sheet?.issues.find((i) => i.question && !i.filed);
    if (
      !sheet ||
      !i?.missing ||
      (body.issue && body.issue !== i.id) ||
      (body.version !== undefined && body.version !== i.version)
    )
      throw new BadRequestException(
        "Question changed. Check the latest request.",
      );
    const key = i.missing;
    const raw = z.string().trim().min(1).max(120).safeParse(body.reference);
    if (!raw.success)
      throw new BadRequestException("Please send a short answer.");
    const answer = normalize(key, raw.data);
    const error = problem(key, answer);
    if (error) throw new BadRequestException(error);
    if (key === "plot") {
      const code = answer.toUpperCase();
      if (!/^[A-Z]-[0-9]{1,5}$/.test(code))
        throw new BadRequestException("Use a code like A-133.");
      await this.refresh(sheet, code);
    } else {
      const candidate = {
        ...i,
        version: i.version + 1,
        details: { ...i.details },
      };
      if (key === "reference") candidate.reference = answer;
      else candidate.details[key as Field] = answer;
      const next = await review(db, sheet.plot, candidate);
      if (next.missing === key) throw new BadRequestException(next.question);
      Object.assign(i, next);
    }
    return this.thread(body.token);
  }
  private attachments = new Map<string, Attachment>();
  @UseGuards(StaffOnly)
  @Post("attachment")
  attachment(@Body("id") id: string) {
    const file = this.attachments.get(id);
    if (!file)
      throw new BadRequestException("Attachment is no longer available.");
    return file;
  }
  @Post("send") async read(@Body() body: unknown) {
    const data = z
      .object({
        source: z.string().trim().max(3000),
        media: upload.optional(),
        demo: z.enum(["receipt", "voice"]).optional(),
        offline: z.boolean(),
      })
      .safeParse(body);
    if (!data.success)
      throw new BadRequestException(
        "Use up to 3000 characters and a supported attachment under 5 MB.",
      );
    const { source: caption, offline, demo, media } = data.data;
    if (
      (demo && (!offline || caption || media)) ||
      (media && offline) ||
      (!demo && !media && !caption)
    )
      throw new BadRequestException(
        "Choose a sample or send your own message.",
      );
    const file = demo ? await exampleMedia(demo) : media;
    const source = demo
      ? mediaSamples[demo].text
      : media
        ? [caption, await transcribe(media)].filter(Boolean).join("\n\n")
        : caption;
    const { plot, issues } = await extract(source, offline, db);
    const sheet: Sheet = {
      id: randomUUID(),
      source,
      plot,
      media: file
        ? file.mime.startsWith("audio/")
          ? "audio"
          : "image"
        : undefined,
      caption: file ? caption : undefined,
      mode: offline ? "Sample" : "Gemini",
      issues: issues.map((i) => ({
        ...i,
        id: randomUUID(),
        version: 0,
        checks: [],
      })),
    };
    await this.refresh(sheet, plot);
    const token = randomUUID();
    if (file) this.attachments.set(sheet.id, file);
    this.pending.set(token, sheet);
    return { token };
  }
  private find(id: string) {
    for (const [token, sheet] of this.pending) {
      const issue = sheet.issues.find((i) => i.id === id);
      if (issue) return { sheet, issue, token };
    }
  }
  @UseGuards(StaffOnly)
  @Post("revise")
  async revise(@Body() body: unknown) {
    const r = z
      .object({
        id: z.string().uuid(),
        version: z.number(),
        kind: z.enum(kinds),
        details: detailsSchema,
        reference: z.string().trim().max(64),
        summary: z.string().trim().min(1).max(240),
      })
      .safeParse(body);
    if (!r.success) throw new BadRequestException("Check the supplied fields.");
    const entry = this.find(r.data.id);
    if (!entry || entry.issue.filed || entry.issue.version !== r.data.version)
      throw new BadRequestException("Draft changed. Review again.");
    const { issue, sheet } = entry;
    const candidate = {
      ...issue,
      ...r.data,
      details: clean(r.data.kind, r.data.details),
      version: issue.version + 1,
    };
    if (!["payment", "fee"].includes(candidate.kind)) candidate.reference = "";
    const updated = await review(db, sheet.plot, candidate);
    if (issue.version !== r.data.version || issue.filed)
      throw new BadRequestException("Draft changed.");
    Object.assign(issue, updated);
    return updated;
  }
  @UseGuards(StaffOnly)
  @Post("approve")
  async approve(@Body() body: unknown, @Headers("x-review") confirm: string) {
    const parsed = z
      .object({
        id: z.string().uuid(),
        plot: z.string(),
        kind: z.enum(kinds),
        summary: z.string().trim().min(1).max(240),
        reference: z.string().trim().max(64),
        evidence: z.string(),
        details: detailsSchema,
        version: z.number(),
      })
      .safeParse(body);
    if (!parsed.success)
      throw new BadRequestException("Check the supplied fields.");
    const { id, plot, kind, summary, reference, evidence, details, version } =
      parsed.data;
    const entry = this.find(id);
    if (!entry || entry.issue.filed) return { id, inserted: false };
    const { token, sheet, issue } = entry;
    if (
      confirm !== "confirm" ||
      kind !== issue.kind ||
      sheet.plot !== plot ||
      issue.evidence !== evidence
    )
      throw new ForbiddenException("Review expired. Reopen the message.");
    if (issue.version !== version)
      throw new BadRequestException("New information arrived. Review again.");
    if (issue.missing)
      throw new BadRequestException(
        "Wait for the sender or recheck corrected fields.",
      );
    const current = await review(db, plot, {
      ...issue,
      summary,
      reference,
      details: clean(kind, details),
    });
    if (
      current.blocked ||
      current.question ||
      JSON.stringify(current.checks) !== JSON.stringify(issue.checks)
    ) {
      throw new BadRequestException(
        current.blocked ||
          current.question ||
          "Values changed. Recheck before filing.",
      );
    }
    if (issue.version !== version || issue.filed)
      throw new BadRequestException("Draft changed. Review again.");
    const rows = await db.query(
      "INSERT INTO filings(id,plot,kind,summary,reference,evidence,details,source_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING id",
      [
        id,
        plot || null,
        kind,
        summary,
        ["fee", "payment"].includes(kind) ? reference : "",
        evidence,
        JSON.stringify(current.details),
        sheet.id,
      ],
    );
    if (!rows.length)
      throw new BadRequestException("Already filed. Check the register.");
    Object.assign(issue, current, { filed: true });
    if (sheet.issues.every((i) => i.filed)) {
      this.pending.delete(token);
      this.attachments.delete(sheet.id);
    }
    return { id, inserted: true };
  }
}
@Module({ controllers: [Api] })
class App {}
async function main() {
  db = await database(process.env.DATABASE_URL, process.env.DATA_DIR);
  const app = await NestFactory.create<NestExpressApplication>(App);
  app.useBodyParser("json", { limit: "7mb" });
  await app.listen(Number(process.env.API_PORT || 4100), "127.0.0.1");
}
main();
