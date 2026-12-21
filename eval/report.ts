import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { evaluationSet } from "./cases";
import { type Attempt, metrics, score } from "./score";
const { holdout, cases, root } = evaluationSet(process.argv.slice(2));
const id = readFileSync(root + "/latest.txt", "utf8").trim();
if (!/^[0-9TZ-]+$/.test(id)) throw Error("Invalid run");
const dir = root + "/" + id;
const meta = JSON.parse(readFileSync(dir + "/meta.json", "utf8"));
if (
  meta.selection &&
  JSON.stringify(meta.selection) !== JSON.stringify(cases.map((c) => c.id))
)
  throw Error("Replay selection differs");
const fingerprint = createHash("sha256");
for (const path of [
  root.endsWith("unseen")
    ? "eval/unseen.json"
    : holdout
      ? "eval/holdout.json"
      : "eval/suite.json",
  ...cases.flatMap((c) => (c.file ? [c.file] : [])),
])
  fingerprint.update(readFileSync(path));
if (meta.dataset !== fingerprint.digest("hex"))
  throw Error(
    "Dataset changed since evaluation. Restore the original fixtures to rescore.",
  );
const attempts: Attempt[] = readFileSync(dir + "/attempts.jsonl", "utf8")
  .trim()
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const results = cases.flatMap((c) => {
  const records = attempts.filter((a) => a.id === c.id);
  return records.length
    ? [
        {
          first: score(c, records[0]),
          latest: score(c, records.at(-1)!),
          tries: records.length,
        },
      ]
    : [];
});
const first = results.map((r) => r.first),
  latest = results.map((r) => r.latest);
const calls = attempts
  .flatMap((a) => a.events)
  .filter((e) => e.type === "model");
const tokens = calls.reduce(
  (t, e) => {
    if (e.input != null && e.total != null) {
      t.measured++;
      t.input += e.input;
      t.output += e.total - e.input;
      t.audio += e.stage === "audio" ? e.input : 0;
    }
    return t;
  },
  { measured: 0, input: 0, output: 0, audio: 0 },
);
const estimate =
  meta.model === "gemini-3.1-flash-lite" && tokens.measured
    ? ((tokens.input + tokens.audio) * 0.25 + tokens.output * 1.5) / 1e6
    : null;
const groups = Object.fromEntries(
  [...new Set(cases.flatMap((c) => [c.bucket, c.set]))].map((k) => [
    k,
    metrics(first.filter((r) => r.bucket === k || r.set === k)),
  ]),
);
const report = {
  id,
  ...meta,
  total: cases.length,
  attempted: first.length,
  pending: cases
    .filter((c) => !first.some((r) => r.id === c.id))
    .map((c) => c.id),
  attempts: attempts.length,
  rateLimits: calls.filter((e) => e.status === 429).length,
  requests: calls.length,
  tokens,
  estimatedStandardUSD: estimate,
  first: metrics(first),
  latest: metrics(latest),
  groups,
  results,
};
writeFileSync(dir + "/report.json", JSON.stringify(report, null, 2) + "\n");
const lines = [
  "# One Inbox evaluation · " + root.split("/").at(-1),
  ...(meta.selection
    ? [
        "",
        "Selected regression replays only — " + meta.selection.join(", "),
        "",
      ]
    : []),
  meta.model + " · " + id,
  "",
  "Dataset SHA-256 `" + meta.dataset + "`",
  "",
  "Pipeline SHA-256 `" + meta.pipeline + "`",
  "",
  "Attempted " +
    first.length +
    " of " +
    cases.length +
    " cases. " +
    attempts.length +
    " attempts, " +
    report.rateLimits +
    " rate limits. Unattempted cases are excluded from denominators.",
  "",
  "| Metric | First attempt | Latest attempt |",
  "| --- | --- | --- |",
];
for (const [k, v] of Object.entries(report.first)) {
  const last = report.latest[k as keyof typeof report.latest];
  const fmt = (n: typeof v) => (Array.isArray(n) ? n.join("/") : (n ?? "n/a"));
  lines.push("| " + k + " | " + fmt(v) + " | " + fmt(last) + " |");
}
lines.push(
  "",
  "## First attempts by group",
  "",
  "| Group | Complete match | Departments | Record types | Fields |",
  "| --- | --- | --- | --- | --- |",
);
for (const [k, g] of Object.entries(groups))
  lines.push(
    "| " +
      k +
      " | " +
      g.full.join("/") +
      " | " +
      g.departments.join("/") +
      " | " +
      g.routes.join("/") +
      " | " +
      g.fields.join("/") +
      " |",
  );
lines.push(
  "",
  "## Latest attempts by group",
  "",
  "| Group | Complete match | Departments | Record types | Fields |",
  "| --- | --- | --- | --- | --- |",
  ...Object.keys(groups).map((k) => {
    const g = metrics(latest.filter((r) => r.bucket === k || r.set === k));
    return (
      "| " +
      k +
      " | " +
      [g.full, g.departments, g.routes, g.fields]
        .map((pair) => pair.join("/"))
        .join(" | ") +
      " |"
    );
  }),
  "",
  "## Usage across attempts",
  "",
  tokens.input +
    " input and " +
    tokens.output +
    " other tokens measured across " +
    tokens.measured +
    "/" +
    calls.length +
    " requests. Standard estimate in USD " +
    (estimate?.toFixed(5) ?? "unavailable") +
    ". See eval/README.md for assumptions.",
  "",
  "## First-pass mismatches",
  "",
);
if (first.every((r) => r.pass)) lines.push("None among attempted cases.");
for (const r of first.filter((r) => !r.pass))
  lines.push("- " + r.id + " — " + r.errors.join(". ").replaceAll(".. ", ". "));
lines.push("", "## Remaining mismatches after retries", "");
for (const r of latest.filter((r) => !r.pass))
  lines.push("- " + r.id + " — " + r.errors.join(". ").replaceAll(".. ", ". "));
if (latest.every((r) => r.pass)) lines.push("None among attempted cases.");
if (report.pending.length)
  lines.push("", "Pending cases include " + report.pending.join(", "));
writeFileSync(dir + "/report.md", lines.join("\n") + "\n");
console.log(dir, report.first, report.attempted, "of", report.total);
