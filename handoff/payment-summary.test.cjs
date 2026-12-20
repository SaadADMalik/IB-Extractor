// Run from the repository root with node --import tsx --test handoff/payment-summary.test.cjs
// Isolated PostgreSQL in memory. No external model calls or filings.
const test = require("node:test");
const assert = require("node:assert/strict");
const { database } = require("../server/db.ts");
const { validate } = require("../server/extract.ts");
const { review } = require("../server/review.ts");

test("A rechecked deposit cannot stay ready with a superseded amount in its summary", async () => {
  const db = await database("", "memory://");
  try {
    const source = "Plot A-133 installment paid PKR 32500, receipt TEST-56974";
    const { plot, issues: [original] } = validate(source, {
      plot: "A-133",
      issues: [{
        kind: "payment",
        summary: "Reported payment",
        evidence: source,
        values: [{ key: "amount", value: "32500" }],
        reference: "TEST-56974",
      }],
    });
    assert.equal(original.details.amount, "32500");
    const revised = await review(db, plot, {
      ...original, id: "test", version: 2, checks: [],
      details: { ...original.details, amount: "19765" },
      sources: { ...original.sources, amount: { origin: "Staff", quote: "19765" } },
    });
    assert.equal(revised.details.amount, "19765");
    if (!revised.blocked && !revised.question) {
      assert.doesNotMatch(revised.summary, /32,?500/);
    }
  } finally {
    await db.close();
  }
});
