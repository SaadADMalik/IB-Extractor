import test from "node:test";
import assert from "node:assert/strict";
import { requestDepartments, type Kind } from "../shared";
import { Access } from "./access";
import { database } from "./db";
import { validate } from "./extract";
import { review } from "./review";
import { inventory } from "../eval/cases";

test("every general request stays in its department and uses the quoted request", async () => {
  const db = await database("", "memory://");
  try {
    for (const [key, department] of Object.entries(requestDepartments)) {
      const kind = key as Kind;
      const evidence = "Please send the paperwork.";
      const r = validate(evidence, {
        plot: "",
        issues: [
          {
            kind,
            summary: "Request",
            evidence,
            values: [
              { key: "amount", value: "70000" },
              { key: "requestText", value: "Made up" },
            ],
          },
        ],
      });
      const issue = r.issues[0];
      assert.deepEqual(issue.details, { requestText: evidence });
      assert.equal(issue.sources?.requestText?.quote, evidence);
      const draft = await review(db, "", {
        ...issue,
        id: key,
        version: 1,
        checks: [],
      });
      assert.equal(
        draft.missing,
        ["serviceRequest", "marketingRequest"].includes(key) ? "" : "plot",
      );
      const access = new Access([
        { name: "Staff", department, password: "example-only" },
      ]);
      const token = access.login("example-only").session;
      for (const other of Object.keys(requestDepartments))
        assert.equal(access.allows(token, other as Kind), other === key);
    }
    assert.deepEqual(await db.query("SELECT * FROM filings"), []);
  } finally {
    await db.close();
  }
});
test("same-team requests retain independent evidence and reject invented quotes", () => {
  const a = "Issue a pass.",
    b = "Reserve the hall.";
  const issues = [a, b].map((evidence) => ({
    kind: "serviceRequest",
    summary: "Request",
    evidence,
  }));
  assert.deepEqual(
    validate(a + " " + b, { plot: "", issues }).issues.map(
      (i) => i.details.requestText,
    ),
    [a, b],
  );
  assert.throws(() => validate(a, { plot: "", issues }), /quoted/);
});
test("unseen cases are separate from both earlier sets", () => {
  const old = new Set([...inventory(), ...inventory(true)].map((c) => c.text));
  const fresh = inventory(false, true);
  assert.equal(fresh.length, 36);
  assert.ok(fresh.every((c) => !!c.text && !old.has(c.text)));
  for (const kind of Object.keys(requestDepartments))
    assert.equal(fresh.filter((c) => c.issues[0].kind === kind).length, 5);
});
