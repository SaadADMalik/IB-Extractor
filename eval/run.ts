import "../server/env";
import { database } from "../server/db";
import { exampleMedia, transcribe } from "../server/media";
import { extract } from "../server/extract";
import { review } from "../server/review";
import { cases } from "./cases";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
async function run() {
  if (!process.env.GEMINI_API_KEY)
    throw Error("Set GEMINI_API_KEY before a live evaluation.");
  const db = await database("", "memory://");
  const previous =
    process.argv.includes("--resume") && existsSync("eval/results.json")
      ? JSON.parse(readFileSync("eval/results.json", "utf8")).results
      : [];
  const results: any[] = previous.filter((r: any) => !r.error);
  try {
    await db.query(
      `INSERT INTO plots(code,status,owner,dues_pkr,ledger,marla,overdue_count) VALUES ('Z-900','occupied','Test Owner',125000,'Test balance',7,2),('Z-901','available',null,0,'Clear',7,0),('Z-902','reserved',null,0,'Clear',7,0),('Z-903','occupied','Test Owner',0,'Clear',7,0)`,
    );
    for (const c of cases) {
      if (results.some((r) => r.id === c.id)) continue;
      let stop = false;
      try {
        const source = c.media
          ? await transcribe(await exampleMedia(c.media))
          : c.text!;
        const { plot, issues } = await extract(source, false, db);
        const drafts = await Promise.all(
          issues.map((i) =>
            review(db, plot, { ...i, id: c.id, version: 1, checks: [] }),
          ),
        );
        const actual = drafts.map((d) => d.kind).sort();
        const route = actual.join() === [...c.kinds].sort().join();
        const missing = drafts
          .map((d) => d.missing)
          .filter(Boolean)
          .sort()
          .join();
        const blocked = drafts.some((d) => d.blocked);
        const decision =
          missing === (c.missing || "") && blocked === !!c.blocked;
        const values = Object.assign(
          {},
          ...drafts.map((i) => ({ ...i.details, reference: i.reference })),
        );
        const fields = Object.entries(c.fields || {}).map(([key, expected]) => {
          const got = String(values[key] || "").replace(/^block /i, "");
          return {
            key,
            expected,
            got,
            match: got.toLowerCase() === expected.toLowerCase(),
          };
        });
        results.push({
          id: c.id,
          route,
          actual,
          decision,
          missing,
          blocked,
          fields,
          pass: route && decision && fields.every((f) => f.match),
        });
      } catch (e) {
        const error = (e as Error).message;
        results.push({ id: c.id, error });
        stop = error.includes("429") || error.includes("403");
      }
      const completed = results.filter((r) => !r.error);
      const fields = completed.flatMap((r) => r.fields);
      const report = {
        date: new Date().toISOString(),
        model: process.env.GEMINI_MODEL || "gemini-3.1-flash-lite",
        total: cases.length,
        attempted: results.length,
        completed: completed.length,
        routeMatches: completed.filter((r) => r.route).length,
        decisionMatches: completed.filter((r) => r.decision).length,
        fieldMatches: fields.filter((f) => f.match).length,
        fieldChecks: fields.length,
        fullMatches: completed.filter((r) => r.pass).length,
        results,
      };
      for (const pending of previous)
        if (!results.some((r) => r.id === pending.id))
          report.results = [...report.results, pending];
      report.attempted = report.results.length;
      writeFileSync(
        "eval/results.json",
        JSON.stringify(report, null, 2) + "\n",
      );
      console.log(
        c.id,
        results.at(-1)?.error || (results.at(-1)?.pass ? "pass" : "mismatch"),
      );
      if (stop) break;
      if (c !== cases.at(-1)) await wait(4000);
    }
    if ((await db.query("SELECT * FROM filings")).length)
      throw Error("Unexpected filing");
  } finally {
    await db.close();
  }
}
void run();
