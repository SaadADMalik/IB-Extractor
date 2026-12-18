import test from "node:test";
import assert from "node:assert/strict";
import { normalize, problem } from "../shared";
import { checkScope, isPaymentCommitment } from "./intake";
import { validate } from "./extract";
import { review } from "./review";
import { database } from "./db";

const delivery =
  "The dinner buckets and vase lamps will reach you in a few days.";
const promise = { kind: "promise", summary: "delivery", evidence: delivery };
const payment = (amount: string) => ({
  kind: "payment",
  summary: "Payment received",
  evidence: "Recd Payment",
  values: [{ key: "amount", value: amount }],
});
test("the historical invoice never produces a departmental draft", () => {
  const source =
    "Bought of Allentown Crockery Co.\nDEC 6 1897\n4 13 16 00\nRecd Payment\n" +
    delivery;
  assert.throws(
    () => validate(source, { plot: "", issues: [payment("16 00"), promise] }),
    /How does this document relate/,
  );
  assert.throws(
    () => checkScope("Retail invoice. Qty 1. Lamps. Total 16.00"),
    /No record/,
  );
  assert.doesNotThrow(() =>
    checkScope("Etihad Town installment invoice for A-133"),
  );
  assert.doesNotThrow(() => checkScope("Bank deposit slip"));
});
test("a delivery date is not a payment promise, even next to a payment", () => {
  const source = "Plot A-133. Recd Payment PKR 16.00. " + delivery;
  const result = validate(source, {
    plot: "A-133",
    issues: [promise, payment("16.00")],
  });
  assert.deepEqual(
    result.issues.map((i) => i.kind),
    ["payment"],
  );
  assert.equal(result.issues[0].details.amount, "16");
  assert.throws(
    () => validate(delivery, { plot: "", issues: [promise] }),
    /commitment/,
  );
  assert.equal(
    isPaymentCommitment("PKR 1500 paid, will deliver next Friday"),
    false,
  );
  assert.equal(isPaymentCommitment("I will not pay the dues."), false);
  for (const s of [
    "I will pay 50000 by Friday",
    "25 Dec tak 1 lakh dene ka wada kiya hai",
    "میں قسط کل ادا کروں گا",
  ])
    assert.ok(isPaymentCommitment(s));
});
test("ambiguous OCR columns and foreign currency require a fresh amount", async () => {
  const db = await database("", "memory://");
  try {
    for (const [printed, guess] of [
      ["16 00", "16 00"],
      ["16 00", "1600"],
      ["16 00", "16"],
      ["16 00", "00"],
      ["16.00", "16"],
      ["16,00", "16,00"],
      ["USD 1600", "1600"],
      ["16 [?]", "16"],
    ]) {
      const source = "A-133 Recd Payment " + printed;
      const i = validate(source, { plot: "A-133", issues: [payment(guess)] })
        .issues[0];
      assert.equal(i.details.amount, undefined, printed);
      const checked = await review(db, "A-133", {
        ...i,
        id: "test",
        checks: [],
        version: 1,
      });
      assert.equal(checked.missing, "amount");
    }
  } finally {
    await db.close();
  }
});
test("preserve exact paisa and legitimate PKR grouping", () => {
  for (const [v, n] of [
    ["PKR 16.50", "16.5"],
    ["16.00", "16"],
    ["1,600", "1600"],
    ["1,25,000", "125000"],
    ["2.75 lakh", "275000"],
    ["۲ لاکھ روپے", "200000"],
  ]) {
    assert.equal(normalize("amount", v), n);
    assert.equal(problem("amount", n), "");
  }
  for (const v of ["16 00", "1,60", "1.234"])
    assert.ok(problem("amount", normalize("amount", v)));
});
