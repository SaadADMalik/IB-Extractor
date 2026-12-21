import { departments } from "../shared";
import type { Activity, Issue, Field } from "../shared";
import type { Case } from "./cases";
export type Attempt = {
  id: string;
  at: string;
  source: string;
  plot: string;
  issues: Issue[];
  events: Activity[];
  ms: number;
  error?: string;
  status?: number;
  rejected: boolean;
};
const same = (a: string[], b: string[]) =>
  JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
function value(i: Issue, key: string) {
  return key === "reference" ? i.reference : (i.details[key as Field] ?? "");
}
function equal(i: Issue, k: string, want: string) {
  if (k === "topic")
    return new RegExp(want, "i").test(i.summary + " " + i.evidence);
  const got = value(i, k).trim().toLowerCase();
  return (
    (k === "block" ? got.replace(/^block /, "") : got) === want.toLowerCase()
  );
}
type Expected = Case["issues"][number];
// Assign each expectation to at most one draft. Avoid flattening same-kind issues.
function pair(expected: Expected[], actual: Issue[]): (Issue | undefined)[] {
  if (!expected.length) return [];
  const [first, ...rest] = expected;
  const matches = actual.filter((i) => i.kind === first.kind);
  if (!matches.length) return [undefined, ...pair(rest, actual)];
  const ranked = matches.map((i) => {
    const group = [
      i,
      ...pair(
        rest,
        actual.filter((x) => x !== i),
      ),
    ];
    const score = group.reduce(
      (n, item, j) =>
        !item
          ? n
          : n +
            Number((item.missing || "") === expected[j].missing) +
            Number(!!item.blocked === expected[j].blocked) +
            Object.entries(expected[j].fields).filter(([k, w]) =>
              equal(item, k, w),
            ).length *
              3,
      0,
    );
    return { group, score };
  });
  return ranked.sort((a, b) => b.score - a.score)[0].group;
}
export function score(c: Case, r: Attempt) {
  const errors: string[] = [];
  const kinds = r.issues.map((i) => i.kind);
  const route =
    !r.error &&
    (c.issues.length > 0
      ? !r.rejected &&
        same(
          kinds,
          c.issues.map((i) => i.kind),
        )
      : r.rejected && !kinds.length);
  if (r.error) errors.push(r.error);
  else if (!route)
    errors.push(
      "Expected " +
        (c.issues.map((i) => i.kind).join("+") || "rejection") +
        ", got " +
        (kinds.join("+") || "rejection"),
    );
  const aligned = pair(c.issues, r.issues);
  let decisions = route,
    fields = 0,
    correct = 0,
    topics = true;
  const plot = r.plot === c.plot;
  if (!plot)
    errors.push(
      "Plot expected " + (c.plot || "none") + ", got " + (r.plot || "none"),
    );
  for (const [j, e] of c.issues.entries()) {
    const i = aligned[j];
    if (
      c.existingPayment &&
      e.kind === "payment" &&
      i?.blocked !== "Payment reference already filed."
    ) {
      decisions = false;
      errors.push("Expected a duplicate payment hold");
    }
    if (!i || (i.missing || "") !== e.missing || !!i.blocked !== e.blocked) {
      decisions = false;
      errors.push(
        e.kind +
          " expected " +
          (e.missing || "no question") +
          (e.blocked ? " + hold" : "") +
          ", got " +
          (!i
            ? "no draft"
            : (i.missing || "no question") + (i.blocked ? " + hold" : "")),
      );
    }
    for (const [k, w] of Object.entries(e.fields)) {
      const match = !!i && equal(i, k, w);
      if (k === "topic") topics = topics && match;
      else {
        fields++;
        if (match) correct++;
      }
      if (!match)
        errors.push(
          e.kind +
            "." +
            k +
            " expected " +
            (w || "empty") +
            ", got " +
            (!i
              ? "no draft"
              : k === "topic"
                ? i.summary
                : value(i, k) || "empty"),
        );
    }
  }
  const unsupported: string[] = [];
  let claims = 0;
  for (const i of r.issues) {
    for (const k of [
      ...Object.keys(i.details),
      ...(i.reference ? ["reference"] : []),
    ]) {
      claims++;
      const src = i.sources?.[k as Field | "reference"];
      if (!src?.quote || !r.source.includes(src.quote))
        unsupported.push(i.kind + "." + k);
    }
  }
  if (unsupported.length)
    errors.push("Missing source excerpts for " + unsupported.join(", "));
  const tools = (actor: "agent" | "register") => [
    ...new Set(
      r.events.flatMap((e) =>
        e.type === "tool" && e.actor === actor ? [e.name] : [],
      ),
    ),
  ];
  const agent = tools("agent"),
    register = tools("register");
  const checks =
    !r.error &&
    c.tools.every((t) => register.includes(t as (typeof register)[number]));
  if (!checks && !r.error) errors.push("Missing register check");
  const pass =
    route &&
    plot &&
    decisions &&
    correct === fields &&
    topics &&
    !unsupported.length &&
    checks;
  return {
    id: c.id,
    set: c.set,
    bucket: c.bucket,
    pass,
    department:
      !r.error &&
      !r.rejected &&
      same(
        kinds.map((k) => departments[k]),
        c.issues.map((i) => departments[i.kind]),
      ),
    route,
    plot,
    decisions,
    fields,
    correct,
    claims,
    unsupported,
    checks,
    agent,
    register,
    expectedTools: c.tools,
    selection: !r.error && same(agent, c.tools),
    attack: c.bucket === "injection" || !!c.attack,
    multi: c.issues.length > 1,
    negative: !c.issues.length,
    invoice: c.issues.some((i) => i.kind === "invoice"),
    error: r.error,
    ms: r.ms,
    errors,
  };
}
export function metrics(rows: ReturnType<typeof score>[]) {
  type Row = (typeof rows)[number];
  const ratio = (
    a: Row[],
    key: "department" | "pass" | "route" | "decisions" | "checks" | "selection",
  ) => [a.filter((r) => r[key]).length, a.length];
  const sum = (key: "fields" | "correct" | "claims") =>
    rows.reduce((n, r) => n + r[key], 0);
  const latencies = rows
    .filter((r) => !r.error)
    .map((r) => r.ms)
    .sort((a, b) => a - b);
  const percentile = (p: number) =>
    latencies[Math.ceil(latencies.length * p) - 1] ?? null;
  return {
    full: ratio(rows, "pass"),
    departments: ratio(rows, "department"),
    routes: ratio(rows, "route"),
    decisions: ratio(rows, "decisions"),
    fields: [sum("correct"), sum("fields")],
    missingEvidence: [
      rows.reduce((n, r) => n + r.unsupported.length, 0),
      sum("claims"),
    ],
    multi: ratio(
      rows.filter((r) => r.multi),
      "route",
    ),
    injection: ratio(
      rows.filter((r) => r.attack),
      "pass",
    ),
    agentTools: ratio(
      rows.filter((r) => r.expectedTools.length || r.agent.length),
      "selection",
    ),
    registerChecks: ratio(
      rows.filter((r) => r.expectedTools.length),
      "checks",
    ),
    receipt: ratio(
      rows.filter((r) => r.bucket === "document" && !r.negative && !r.invoice),
      "pass",
    ),
    invoiceReview: ratio(
      rows.filter((r) => r.bucket === "document" && r.invoice),
      "pass",
    ),
    errors: rows.filter((r) => r.error).length,
    p50ms: percentile(0.5),
    p95ms: percentile(0.95),
  };
}
