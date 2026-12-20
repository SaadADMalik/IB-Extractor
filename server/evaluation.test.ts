import { test } from "node:test";
import assert from "node:assert/strict";
import { inventory } from "../eval/cases";
import { score, type Attempt } from "../eval/score";
import { record, withActivity } from "./activity";
import type { Activity, Issue } from "../shared";
const suite = inventory(),
  holdout = inventory(true);
test("frozen inventory keeps regressions and holdout separate", () => {
  assert.equal(suite.length, 100);
  assert.equal(suite.filter((c) => c.set === "regression").length, 48);
  assert.equal(holdout.length, 12);
  assert.ok(
    holdout.every((c) => c.set === "holdout") &&
      suite.every((c) => c.set !== "holdout"),
  );
  const all = [...suite, ...holdout];
  assert.equal(new Set(all.map((c) => c.id)).size, all.length);
  assert.equal(new Set(all.map((c) => c.text ?? c.file)).size, all.length);
});
const empty: Attempt = {
  id: "sample",
  at: "",
  source: "",
  plot: "",
  issues: [],
  events: [],
  ms: 1,
  rejected: true,
};
test("provider failures cannot earn rejection credit", () => {
  const invoice = suite.find((c) => !c.issues.length && !c.plot)!;
  assert.ok(score(invoice, empty).route);
  assert.equal(score(invoice, { ...empty, error: "429" }).pass, false);
});
test("two complaints must match separate drafts in either order", () => {
  const expected = (topic: string) => ({
    kind: "light" as const,
    missing: "plot",
    blocked: false,
    fields: { topic },
  });
  const c = {
    ...suite[0],
    plot: "",
    tools: [],
    issues: [expected("water"), expected("lamp")],
  };
  const draft = (summary: string) =>
    ({
      summary,
      kind: "light",
      missing: "plot",
      details: {},
      evidence: "",
    }) as Issue;
  const r = {
    ...empty,
    rejected: false,
    issues: [draft("lamp"), draft("water")],
  };
  assert.ok(score(c, r).pass);
  assert.equal(
    score(c, { ...r, issues: [draft("lamp"), draft("lamp")] }).pass,
    false,
  );
  assert.equal(
    score(c, { ...r, issues: [draft("lamp and water")] }).route,
    false,
  );
});
test("concurrent staff requests keep activity isolated", async () => {
  const logs: Activity[][] = [[], []];
  await Promise.all(
    logs.map((events, i) =>
      withActivity(events, async () => {
        await Promise.resolve();
        record({
          type: "tool",
          actor: "register",
          name: "tool" + i,
          found: true,
        });
      }),
    ),
  );
  assert.deepEqual(
    logs.map((events) => events.map((e) => e.type === "tool" && e.name)),
    [["tool0"], ["tool1"]],
  );
});
