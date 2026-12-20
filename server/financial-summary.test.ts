import test from "node:test";
import assert from "node:assert/strict";
import { financialSummary, examples } from "../shared";
import { validate } from "./extract";
import { fixture } from "../e2e/fixtures";
import { database } from "./db";
import { review } from "./review";

test("rechecking a correction replaces the extracted amount, including paisa", async () => {
  const db = await database("", "memory://");
  try {
    const source = "Plot A-133 installment paid PKR 32500, receipt TEST-56974";
    const {
      plot,
      issues: [original],
    } = validate(source, {
      plot: "A-133",
      issues: [
        {
          kind: "payment",
          summary: "Deposit",
          evidence: source,
          reference: "TEST-56974",
          values: [{ key: "amount", value: "32500" }],
        },
      ],
    });
    assert.match(original.summary, /32500/);
    for (const amount of ["19765", "87500.5", ""]) {
      const revised = await review(db, plot, {
        ...original,
        id: "test",
        version: 2,
        checks: [],
        details: { amount },
      });
      assert.doesNotMatch(revised.summary, /32500/);
      assert.equal(
        revised.summary,
        amount
          ? "Reported deposit · verify PKR " + amount
          : "Payment reported · confirm amount",
      );
      assert.equal(revised.missing, amount ? "" : "amount");
    }
  } finally {
    await db.close();
  }
});
test("financial summaries use validated fields and omit stale or invalid values", () => {
  assert.equal(
    financialSummary("promise", { amount: "65 hazaar" }),
    "Payment promise · PKR 65000",
  );
  assert.equal(
    financialSummary("payment", { amount: "unclear" }),
    "Payment reported · confirm amount",
  );
  assert.equal(
    financialSummary("booking", {
      price: "44 lac",
      token: "0",
      months: "3 saal",
      size: "5 marla",
    }),
    "5 marla booking request · price PKR 4400000 · reported token PKR 0 · 36 months",
  );
  assert.equal(
    financialSummary("lead", { min: "60 lakh", max: "65 lakh", size: "8" }),
    "Plot enquiry · 8 marla · budget from PKR 6000000 · up to PKR 6500000",
  );
  assert.equal(
    financialSummary("lead", { max: "40 lakh" }),
    "Plot enquiry · up to PKR 4000000",
  );
  assert.equal(financialSummary("light", {}), undefined);
});
test("initial financial drafts overwrite unsupported amounts in model summaries", () => {
  for (const text of [
    examples.Payment,
    examples.Booking,
    examples.Promise,
    examples["New lead"],
  ]) {
    const raw = fixture(text)!;
    const result = validate(text, {
      ...raw,
      issues: raw.issues.map((i) => ({ ...i, summary: "PKR 999999" })),
    });
    assert.equal(result.issues.length, 1);
    const i = result.issues[0];
    assert.equal(i.summary, financialSummary(i.kind, i.details));
    assert.doesNotMatch(i.summary, /999999/);
  }
});
