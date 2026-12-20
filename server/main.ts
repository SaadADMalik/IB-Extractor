import { withActivity } from "./activity";
import type { Activity } from "../shared";
import { isDeepStrictEqual } from "node:util";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { exampleMedia, transcribe, upload, verify } from "./media";
import { AnalysisQueue } from "./queue";
import { Attachment } from "../shared";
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
import {
  Sheet,
  Issue,
  Field,
  kinds,
  fields,
  financialSummary,
  usesReference,
  title,
  normalize,
  problem,
} from "../shared";
import { review, clean, detailsSchema } from "./review";
import { extract } from "./extract";
import { intakeText, paymentContext } from "./intake";
import { CanActivate, ExecutionContext, UseGuards } from "@nestjs/common";
import { Access, staff } from "./access";
import { createHash, randomUUID } from "node:crypto";
const access = new Access(staff(process.env));
let db: Awaited<ReturnType<typeof database>>;
class StaffOnly implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    access.reviewer(ctx.switchToHttp().getRequest().headers["x-session"]);
    return true;
  }
}
class TrialAccess implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    if (process.env.RENDER_TRIAL !== "true") return true;
    const req = ctx.switchToHttp().getRequest();
    if (req.method === "GET" && req.path === "/health") return true;
    if (
      !process.env.TRIAL_GATE ||
      req.headers["x-trial-gate"] !== process.env.TRIAL_GATE
    )
      throw new ForbiddenException();
    if (ctx.getHandler() === Api.prototype.read)
      access.reviewer(req.headers["x-session"]);
    return true;
  }
}
@Controller()
@UseGuards(TrialAccess)
class Api {
  @Post("login") login(@Body("password") password: string) {
    return access.login(password);
  }
  @Post("logout") logout(@Headers("x-session") token: string) {
    access.logout(token);
    return { ok: true };
  }
  @UseGuards(StaffOnly)
  @Get("records")
  async list(@Headers("x-session") session: string) {
    const rows = await db.query(
      "SELECT id,plot,kind,summary,reference,details,created_at,reviewer,audit FROM filings ORDER BY created_at DESC",
    );
    return rows.filter((r) => access.allows(session, r.kind));
  }
  @Get("health") async health() {
    await db.query("SELECT 1 FROM filings LIMIT 1");
    return { ok: true, commit: process.env.RENDER_GIT_COMMIT };
  }
  // Serialize writes to the same in-memory conversation, including sibling drafts.
  private mutations = new Map<string, Promise<unknown>>();
  private async mutate<T>(key: string, action: () => Promise<T>) {
    const previous = this.mutations.get(key);
    const task = (previous ?? Promise.resolve()).then(action, action);
    this.mutations.set(key, task);
    try {
      return await task;
    } finally {
      if (this.mutations.get(key) === task) this.mutations.delete(key);
    }
  }
  private note(
    sheet: Sheet,
    action: "intake" | "reply" | "revision" | "filed" | "dismissed",
    events: Activity[] = [],
  ) {
    const open = sheet.issues.filter((i) => !i.filed);
    sheet.activity = [
      ...(sheet.activity ?? []),
      ...events,
      {
        type: "review" as const,
        action,
        count: open.length,
        waiting: open.filter((i) => i.question).length,
        held: open.filter((i) => i.blocked).length,
      },
    ].slice(-120);
  }
  private history = new WeakMap<Issue, object[]>();
  private pending = new Map<string, Sheet>();
  @UseGuards(StaffOnly)
  @Get("inbox")
  inbox(@Headers("x-session") session: string) {
    return Array.from(this.pending.values()).flatMap((s) => {
      const issues = s.issues.filter((i) => access.allows(session, i.kind));
      if (!issues.some((i) => !i.filed)) return [];
      return [
        {
          ...s,
          issues,
          activity: issues.length === s.issues.length ? s.activity : undefined,
        },
      ];
    });
  }
  @Post("thread") thread(@Body("token") token: string) {
    if (!z.string().uuid().safeParse(token).success)
      throw new BadRequestException("Invalid conversation.");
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
        i.filed
          ? i
          : review(
              db,
              plot,
              { ...i, version: i.version + 1 },
              intakeText(sheet.source),
              sheet.media === "audio" ? (sheet.caption ?? "") : undefined,
            ),
      ),
    );
    sheet.plot = plot;
    // Apply only after all reviews succeed. History is keyed by issue identity.
    updated.forEach((next, index) => Object.assign(sheet.issues[index], next));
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
    access.limit("reply", 90);
    if (
      !z
        .object({
          token: z.string().uuid(),
          issue: z.string().uuid(),
          version: z.number().int().nonnegative(),
          reference: z.string().trim().min(1).max(120),
        })
        .safeParse(body).success
    )
      throw new BadRequestException("Check the question and answer.");
    return this.mutate(body?.token, async () => {
      const sheet = this.pending.get(body?.token);
      const i = sheet?.issues.find((i) => i.question && !i.filed);
      if (
        !sheet ||
        !i?.missing ||
        body.issue !== i.id ||
        body.version !== i.version
      )
        throw new BadRequestException(
          "Question changed. Check the latest request.",
        );
      const events: Activity[] = [];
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
        await withActivity(events, () => this.refresh(sheet, code));
        sheet.plotOrigin = "Reply";
      } else {
        const candidate = {
          ...i,
          version: i.version + 1,
          details: { ...i.details },
        };
        if (key === "reference") candidate.reference = answer;
        else candidate.details[key as Field] = answer;
        candidate.sources = {
          ...candidate.sources,
          [key]: { origin: "Reply", quote: raw.data },
        };
        const next = await withActivity(events, () =>
          review(db, sheet.plot, candidate),
        );
        if (next.missing === key) throw new BadRequestException(next.question);
        Object.assign(i, next);
      }
      this.note(sheet, "reply", events);
      return this.thread(body.token);
    });
  }
  private requirePaymentEvidence(sheet: Sheet, issue: Issue) {
    if (
      issue.kind === "payment" &&
      !paymentContext(intakeText(sheet.source), issue.evidence)
    )
      throw new BadRequestException(
        "A payment needs a deposit claim or receipt in the original evidence.",
      );
  }
  private attachments = new Map<string, Attachment>();
  @UseGuards(StaffOnly)
  @Post("attachment")
  attachment(@Body("id") id: string, @Headers("x-session") session: string) {
    if (!z.string().uuid().safeParse(id).success)
      throw new BadRequestException("Invalid attachment.");
    const sheet = Array.from(this.pending.values()).find((s) => s.id === id);
    if (
      sheet &&
      !sheet.issues.some((i) => !i.filed && access.allows(session, i.kind))
    )
      throw new ForbiddenException();
    const file = this.attachments.get(id);
    if (!file)
      throw new BadRequestException("Attachment is no longer available.");
    return file;
  }
  private readonly analysis = new AnalysisQueue();
  private processing = 0;
  private processingMedia = 0;
  private submissions = new Map<
    string,
    { digest: string; result: Promise<{ token: string }> }
  >();
  @Post("send") async read(@Body() body: unknown) {
    access.limit("send");
    const data = z
      .object({
        source: z.string().trim().max(3000),
        requestId: z.string().uuid().optional(),
        media: upload.optional(),
        demo: z.enum(["receipt", "voice"]).optional(),
      })
      .safeParse(body);
    if (!data.success)
      throw new BadRequestException(
        "Use up to 3000 characters and a supported attachment under 5 MB.",
      );
    const { source: caption, demo, media } = data.data;
    if ((demo && (caption || media)) || (!demo && !media && !caption))
      throw new BadRequestException(
        "Choose a sample or send your own message.",
      );
    const { requestId } = data.data;
    const activity: Activity[] = [];
    const run = () =>
      this.analysis.run(() =>
        withActivity(activity, async () => {
          if (
            this.pending.size + this.processing >= 100 ||
            ((demo || media) &&
              this.attachments.size + this.processingMedia >= 25)
          )
            throw new BadRequestException(
              "Inbox capacity reached. Ask staff to clear pending items.",
            );
          this.processing++;
          if (demo || media) this.processingMedia++;
          try {
            const file = demo ? await exampleMedia(demo) : media;
            const source = file
              ? [caption, await transcribe(file)].filter(Boolean).join("\n\n")
              : caption;
            const { plot, issues } = await extract(source, db);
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
              activity,
              mode: "Gemini",
              plotOrigin: plot ? "Message" : undefined,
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
            this.note(sheet, "intake");
            this.pending.set(token, sheet);
            return { token };
          } finally {
            this.processing--;
            if (demo || media) this.processingMedia--;
          }
        }),
      );
    if (media) verify(media);
    if (!requestId) return run();
    const digest = createHash("sha256")
      .update(JSON.stringify(data.data))
      .digest("hex");
    const existing = this.submissions.get(requestId);
    if (existing) {
      if (existing.digest !== digest)
        throw new BadRequestException(
          "Use a new request ID for a different submission.",
        );
      return existing.result;
    }
    const result = run();
    this.submissions.set(requestId, { digest, result });
    try {
      const sent = await result;
      setTimeout(
        () => this.submissions.delete(requestId),
        15 * 60 * 1000,
      ).unref();
      return sent;
    } catch (error) {
      this.submissions.delete(requestId);
      throw error;
    }
  }
  private find(id: string) {
    for (const [token, sheet] of this.pending) {
      const issue = sheet.issues.find((i) => i.id === id);
      if (issue) return { sheet, issue, token };
    }
  }
  private releaseClosed(token: string, sheet: Sheet) {
    if (sheet.issues.every((i) => i.filed)) {
      this.pending.delete(token);
      this.attachments.delete(sheet.id);
    }
  }
  @UseGuards(StaffOnly)
  @Post("dismiss")
  async dismiss(
    @Body() body: unknown,
    @Headers("x-session") session: string,
    @Headers("x-review") confirm: string,
  ) {
    const parsed = z
      .object({ id: z.string().uuid(), version: z.number().int() })
      .strict()
      .safeParse(body);
    if (!parsed.success || confirm !== "confirm")
      throw new BadRequestException(
        "Confirm the current draft before dismissing.",
      );
    const { id, version } = parsed.data;
    const token = this.find(id)?.token;
    if (!token) throw new BadRequestException("Draft already closed.");
    return this.mutate(token, async () => {
      const entry = this.find(id);
      if (!entry || entry.issue.filed || entry.issue.version !== version)
        throw new BadRequestException("Draft changed. Review again.");
      const { sheet, issue } = entry;
      access.require(session, issue.kind);
      sheet.issues = sheet.issues.filter((item) => item !== issue);
      // Old activity may describe the dismissed department's private checks.
      sheet.activity = [];
      this.note(sheet, "dismissed");
      this.releaseClosed(token, sheet);
      return { dismissed: true };
    });
  }
  @UseGuards(StaffOnly)
  @Post("revise")
  async revise(@Body() body: unknown, @Headers("x-session") session: string) {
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
    const token = this.find(r.data.id)?.token;
    if (!token) throw new BadRequestException("Draft changed. Review again.");
    return this.mutate(token, async () => {
      const entry = this.find(r.data.id);
      if (!entry || entry.issue.filed || entry.issue.version !== r.data.version)
        throw new BadRequestException("Draft changed. Review again.");
      const { issue, sheet } = entry;
      access.require(session, issue.kind);
      access.require(session, r.data.kind);
      const candidate = {
        ...issue,
        ...r.data,
        details: clean(r.data.kind, r.data.details),
        version: issue.version + 1,
      };
      this.requirePaymentEvidence(sheet, candidate);
      if (usesReference(candidate.kind) && candidate.reference) {
        const error = problem("reference", candidate.reference);
        if (error) throw new BadRequestException(error);
      }
      // An unchanged draft summary may still describe the previous values.
      const generated = financialSummary(candidate.kind, candidate.details);
      if (
        generated !== undefined &&
        candidate.summary !== issue.summary &&
        candidate.summary !== generated
      )
        throw new BadRequestException(
          "Edit the financial fields and recheck the draft to update its summary.",
        );
      if (
        candidate.kind !== issue.kind &&
        generated === undefined &&
        candidate.summary === issue.summary
      )
        candidate.summary = title[candidate.kind];
      if (!usesReference(candidate.kind)) candidate.reference = "";
      const events: Activity[] = [];
      candidate.sources = {};
      for (const key of [...fields[candidate.kind], "reference" as const]) {
        const value =
          key === "reference" ? candidate.reference : candidate.details[key];
        const old = key === "reference" ? issue.reference : issue.details[key];
        if (value)
          candidate.sources[key] =
            old === value && issue.sources?.[key]
              ? issue.sources[key]
              : { origin: "Staff", quote: value };
      }
      const updated = await withActivity(events, () =>
        review(db, sheet.plot, candidate),
      );
      if (issue.version !== r.data.version || issue.filed)
        throw new BadRequestException("Draft changed.");
      Object.assign(issue, updated);
      const history = this.history.get(issue) ?? [];
      history.push({
        action: "rechecked",
        reviewer: access.reviewer(session).name,
        at: new Date().toISOString(),
        version: updated.version,
      });
      this.history.set(issue, history.slice(-100));
      this.note(sheet, "revision", events);
      return updated;
    });
  }
  @UseGuards(StaffOnly)
  @Post("approve")
  async approve(
    @Headers("x-session") session: string,
    @Body() body: unknown,
    @Headers("x-review") confirm: string,
  ) {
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
    access.require(session, kind);
    const thread = this.find(id)?.token;
    if (confirm !== "confirm") throw new ForbiddenException();
    const replay = async () => {
      const rows = await db.query(
        "SELECT id FROM filings WHERE id=$1 AND kind=$2",
        [id, kind],
      );
      if (!rows.length)
        throw new BadRequestException(
          "Draft closed without filing. Check the register.",
        );
      return { id, inserted: false };
    };
    if (!thread) return replay();
    return this.mutate(thread, async () => {
      const entry = this.find(id);
      if (!entry || entry.issue.filed) return replay();
      const { token, sheet, issue } = entry;
      access.require(session, issue.kind);
      if (
        confirm !== "confirm" ||
        kind !== issue.kind ||
        sheet.plot !== plot ||
        issue.evidence !== evidence
      )
        throw new ForbiddenException("Review expired. Reopen the message.");
      if (issue.version !== version)
        throw new BadRequestException("New information arrived. Review again.");
      this.requirePaymentEvidence(sheet, issue);
      if (issue.missing)
        throw new BadRequestException(
          "Wait for the sender or recheck corrected fields.",
        );
      if (
        reference !== issue.reference ||
        !isDeepStrictEqual(clean(kind, details), issue.details)
      )
        throw new BadRequestException("Recheck changed fields before filing.");
      const events: Activity[] = [];
      const current = await withActivity(events, () =>
        review(db, plot, {
          ...issue,
          summary,
          reference,
          details: clean(kind, details),
        }),
      );
      if (current.summary !== summary)
        throw new BadRequestException(
          "The summary differs from the checked financial fields. Recheck the draft before filing.",
        );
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
        "INSERT INTO filings(id,plot,kind,summary,reference,evidence,details,source_id,reviewer,audit) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING id",
        [
          id,
          plot || null,
          kind,
          current.summary,
          usesReference(kind) ? reference : "",
          evidence,
          JSON.stringify(current.details),
          sheet.id,
          access.reviewer(session).name,
          JSON.stringify([
            ...(this.history.get(issue) ?? []),
            {
              action: "approved",
              reviewer: access.reviewer(session).name,
              at: new Date().toISOString(),
              version,
            },
          ]),
        ],
      );
      if (!rows.length)
        throw new BadRequestException("Already filed. Check the register.");
      Object.assign(issue, current, { filed: true });
      this.note(sheet, "filed", events);
      this.releaseClosed(token, sheet);
      return { id, inserted: true };
    });
  }
}
@Module({ controllers: [Api] })
class App {}
async function main() {
  db = await database(process.env.DATABASE_URL, process.env.DATA_DIR);
  const app = await NestFactory.create<NestExpressApplication>(App);
  app.useBodyParser("json", { limit: "7mb" });
  if (process.env.RENDER_TRIAL === "true") {
    if (
      process.env.TRIAL_GATE?.length !== 64 ||
      process.env.LOCAL_DEMO === "true"
    )
      throw new Error("Invalid trial configuration");
    await app.listen(Number(process.env.PORT || 10000), "0.0.0.0");
  } else await app.listen(Number(process.env.API_PORT || 4100), "127.0.0.1");
}
main();
