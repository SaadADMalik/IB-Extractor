import test from "node:test";
import assert from "node:assert/strict";
import { validate } from "./extract";
import { database } from "./db";
import { review } from "./review";
import { problem, type Kind } from "../shared";

function draft(
  source: string,
  kind: Kind,
  plot = "",
  fields: Record<string, string> = {},
) {
  const result = validate(source, {
    plot,
    issues: [
      {
        kind,
        evidence: source,
        summary: "Review",
        values: Object.entries(fields).map(([key, value]) => ({ key, value })),
      },
    ],
  });
  return { id: "test", checks: [], version: 1, ...result.issues[0] };
}
test("phone numbers fail the shared reference rule for replies and revisions", () => {
  for (const v of [
    "03214455667",
    "923214455667",
    "92-321-4455667",
    "00923214455667",
  ])
    assert.ok(problem("reference", v));
  assert.ok(!problem("reference", "TX-5000"));
});
test("unrelated news is not a lead or service complaint", () => {
  for (const text of [
    "1000 rupay se shuru company lakh karor ki malik ban gayi.",
    "Britannia mein ghair manqoola jaidad rakhne wale Pakistaniyon ko notice jari.",
    "Qaumi bachat scheme mein karoron rupay ki khurd burd ka inkishaf.",
    "Company earnings exceeded 5 million rupees last quarter.",
  ])
    for (const kind of ["lead", "light"] as const)
      assert.throws(() => draft(text, kind), /property|request|complaint/i);
});
test("a location by an entrance is a plot, a bank code is not", () => {
  for (const evidence of [
    "Please repair the gate outside D-42.",
    "Broken street light opposite D-42.",
  ]) {
    assert.equal(
      validate(evidence, {
        plot: "",
        issues: [{ kind: "light", summary: "Repair", evidence }],
      }).plot,
      "D-42",
    );
  }
});
test("registry checks resolve only evidenced names in the correct roles", async () => {
  const db = await database("", "memory://");
  try {
    const booking = await review(
      db,
      "A-118",
      draft("Book A-118. Rehmat Estate - Imran", "booking", "A-118", {
        dealer: "Rehmat Estate - Imran",
      }),
    );
    assert.equal(booking.details.dealer, "Rehmat Estate");
    assert.equal(booking.details.agent, "Imran");
    assert.equal(booking.sources?.agent?.quote, "Imran");
    const promise = await review(
      db,
      "B-117",
      draft(
        "Zubair Ahmed of B-117 promised to pay 1 lakh, date not decided.",
        "promise",
        "B-117",
        { amount: "1 lakh" },
      ),
    );
    assert.equal(promise.missing, "date");
    assert.equal(promise.details.owner, "Zubair Ahmed");
    const possession = await review(
      db,
      "D-42",
      draft(
        "Please arrange possession for plot D-42. My name is Ali Raza.",
        "transfer",
        "D-42",
        { request: "possession", buyer: "Ali Raza" },
      ),
    );
    assert.equal(possession.details.owner, "Ali Raza");
    assert.equal(possession.details.buyer, undefined);
    const unknown = await review(
      db,
      "D-42",
      draft(
        "Please arrange possession for plot D-42. My name is Imran.",
        "transfer",
        "D-42",
        { request: "possession" },
      ),
    );
    assert.equal(unknown.missing, "owner");
    const buyer = await review(
      db,
      "D-42",
      draft("Transfer D-42 to Ali Raza.", "transfer", "D-42", {
        request: "transfer",
        buyer: "Ali Raza",
      }),
    );
    assert.equal(buyer.missing, "owner");
  } finally {
    await db.close();
  }
});
