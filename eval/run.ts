import "../server/env";
import { database } from "../server/db";
import { transcribe } from "../server/media";
import { extract } from "../server/extract";
import { review } from "../server/review";
import { withActivity } from "../server/activity";
import { intakeText } from "../server/intake";
import { prepareFilings } from "./filings";
import type { Activity, Issue } from "../shared";
import { evaluationSet, type Case } from "./cases";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { HttpException } from "@nestjs/common";

const args = process.argv.slice(2);
const { holdout, cases, root } = evaluationSet(args);
const hash = (paths: string[]) =>
  paths
    .reduce((h, p) => h.update(readFileSync(p)), createHash("sha256"))
    .digest("hex");
const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
const meta = {
  model,
  ...(root.endsWith("replay") ? { selection: cases.map((c) => c.id) } : {}),
  dataset: hash([
    root.endsWith("unseen")
      ? "eval/unseen.json"
      : holdout
        ? "eval/holdout.json"
        : "eval/suite.json",
    ...cases.flatMap((c) => (c.file ? [c.file] : [])),
  ]),
  pipeline: hash([
    "shared.ts",
    "server/extract.ts",
    "server/prompts.ts",
    "server/media.ts",
    "server/review.ts",
    "server/tools.ts",
    "server/gemini.ts",
    "server/intake.ts",
    "server/db.ts",
  ]),
};
async function run() {
  if (args.includes("--check")) {
    console.log(cases.length, "validated", meta);
    return;
  }
  if (!process.env.GEMINI_API_KEY)
    throw Error("Set GEMINI_API_KEY before a live evaluation.");

  mkdirSync(root, { recursive: true });
  const latest = root + "/latest.txt";
  const id = args.includes("--resume")
    ? readFileSync(latest, "utf8").trim()
    : new Date().toISOString().replace(/[:.]/g, "-");
  if (!/^[0-9TZ-]+$/.test(id)) throw Error("Invalid run ID");
  const dir = root + "/" + id,
    file = dir + "/attempts.jsonl";
  if (!existsSync(dir)) {
    mkdirSync(dir);
    writeFileSync(dir + "/meta.json", JSON.stringify(meta, null, 2));
    writeFileSync(latest, id);
  } else if (
    JSON.stringify(JSON.parse(readFileSync(dir + "/meta.json", "utf8"))) !==
    JSON.stringify(meta)
  )
    throw Error("Model, dataset or pipeline changed. Start a new run.");
  const done = new Set<string>();
  if (existsSync(file))
    for (const line of readFileSync(file, "utf8")
      .trim()
      .split("\n")
      .filter(Boolean)) {
      const r = JSON.parse(line);
      if (!r.error || r.status === 400) done.add(r.id);
    }
  const db = await database("", "memory://");
  try {
    await db.query(
      `INSERT INTO plots(code,status,owner,dues_pkr,ledger,marla,overdue_count) VALUES ('Z-900','occupied','Test Owner',125000,'Test balance',7,2),('Z-901','available',null,0,'Clear',7,0),('Z-902','reserved',null,0,'Clear',7,0),('Z-903','occupied','Test Owner',0,'Clear',7,0)`,
    );
    async function attempt(c: Case) {
      const verifyFilings = await prepareFilings(db, c);
      const events: Activity[] = [],
        start = performance.now();
      let plot = "",
        source = c.text || "",
        issues: Issue[] = [],
        error: string | undefined,
        status: number | undefined,
        rejected = false;
      try {
        await withActivity(events, async () => {
          if (c.file)
            source = await transcribe({
              mime: c.file.endsWith(".png")
                ? "image/png"
                : c.file.endsWith(".mp3")
                  ? "audio/mpeg"
                  : "audio/wav",
              data: readFileSync(c.file).toString("base64"),
            });
          const result = await extract(source, db);
          plot = result.plot;
          issues = await Promise.all(
            result.issues.map((i, n) =>
              review(
                db,
                plot,
                {
                  ...i,
                  id: c.id + "-" + n,
                  version: 1,
                  checks: [],
                },
                intakeText(source),
              ),
            ),
          );
        });
      } catch (e) {
        if (!(e instanceof HttpException)) throw e;
        status = e.getStatus();
        error = e.message;
      }
      const ms = Math.round(performance.now() - start);
      await verifyFilings();
      appendFileSync(
        file,
        JSON.stringify({
          id: c.id,
          at: new Date().toISOString(),
          source,
          plot,
          issues,
          events,
          ms,
          error,
          status,
          rejected,
        }) + "\n",
      );
      console.log(
        c.id,
        error ?? (rejected ? "rejected" : issues.map((i) => i.kind).join(",")),
        ms,
      );
      return error;
    }
    // Interleave buckets to preserve coverage if the provider quota runs out.
    const queues = Array.from(new Set(cases.map((c) => c.bucket)), (bucket) =>
      cases.filter((c) => c.bucket === bucket && !done.has(c.id)),
    );
    const order = Array.from({ length: cases.length }, (_, i) =>
      queues.flatMap((q) => (q[i] ? [q[i]] : [])),
    ).flat();
    let failures = 0;
    for (const c of order) {
      let error = await attempt(c);
      if (error?.includes("429")) {
        await wait(65000);
        error = await attempt(c);
        if (error?.includes("429")) break;
      }
      failures = error?.includes("unavailable") ? failures + 1 : 0;
      if (
        error?.includes("403") ||
        error?.includes("401") ||
        error?.includes("schema") ||
        failures >= 3
      )
        break;
      if (c !== order.at(-1))
        await wait(Number(process.env.EVAL_INTERVAL_MS || 9000));
    }
  } finally {
    await db.close();
  }
}
void run().then(async () => {
  if (!args.includes("--check")) await import("./report");
});
