import test from "node:test";
import assert from "node:assert/strict";
import { exampleMedia, transcribe, verify, verifyBudget } from "./media";
import { validate, extract } from "./extract";
import { mediaSamples } from "../e2e/fixtures";
import { normalize } from "../shared";
import { database } from "./db";
import { review } from "./review";
test("transcription verifies bytes, sends the original and rejects silence", async (t) => {
  const old = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "fake";
  t.after(() => {
    if (old) process.env.GEMINI_API_KEY = old;
    else delete process.env.GEMINI_API_KEY;
  });
  const photo = await exampleMedia("receipt"),
    voice = await exampleMedia("voice");
  verify(photo);
  verify(voice);
  assert.throws(() => verify({ ...voice, mime: "image/png" }));
  t.mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
    const payload = JSON.parse(String(init.body));
    const part = payload.contents[0].parts[0].inlineData;
    const audio = part.mimeType === "audio/wav";
    assert.equal(part.data, audio ? voice.data : photo.data);
    return Response.json({
      candidates: [
        {
          content: {
            parts: [{ text: audio ? "EMPTY" : mediaSamples.receipt.text }],
          },
        },
      ],
    });
  });
  assert.equal(await transcribe(photo), mediaSamples.receipt.text);
  await assert.rejects(transcribe(voice), /clearer photo/);
});
test("OCR evidence maps back to original lines and never invents a payment", () => {
  const source = "Payment slip\nAmount   PKR 125,000\nReference DEMO-7281";
  const read = (evidence: string, amount: string) =>
    validate(source, {
      plot: "",
      issues: [
        {
          kind: "payment",
          summary: "Verify deposit",
          evidence,
          values: [{ key: "amount", value: amount }],
        },
      ],
    }).issues[0];
  assert.equal(
    read("Amount PKR 125,000", "125,000").evidence,
    "Amount   PKR 125,000",
  );
  assert.equal(
    read("Payment slip ... 125,000", "125,000").details.amount,
    "125000",
  );
  assert.throws(() => read("Payment 8888", "8888"));
});
test("Urdu digits, units and mixed script plot codes", () => {
  assert.equal(normalize("amount", "۲ لاکھ روپے"), "200000");
  assert.equal(normalize("phone", "۰۳۰۰۱۲۳۴۵۶۷"), "03001234567");
  assert.equal(normalize("size", "۱۰ مرلہ"), "10");
  assert.equal(
    validate("Z-۹۰۰ بند ہے", {
      plot: "Z-900",
      issues: [{ kind: "light", summary: "Outage", evidence: "بند ہے" }],
    }).plot,
    "Z-900",
  );
});
test("a complaint without a plot asks the sender without hallucinated lookups", async (t) => {
  const old = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "fake";
  t.after(() => {
    if (old) process.env.GEMINI_API_KEY = old;
    else delete process.env.GEMINI_API_KEY;
  });
  const db = await database("", "memory://");
  const source = "Meri gali ki streetlight kharab hai.";
  t.mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
    assert.equal(JSON.parse(String(init.body)).tools, undefined);
    return Response.json({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  plot: "",
                  issues: [
                    { kind: "light", summary: "Outage", evidence: source },
                  ],
                }),
              },
            ],
          },
        },
      ],
    });
  });
  try {
    const r = await extract(source, db);
    const d = await review(db, r.plot, {
      ...r.issues[0],
      id: "test",
      version: 0,
      checks: [],
    });
    assert.equal(d.missing, "plot");
  } finally {
    await db.close();
  }
});

test("voice ranges require agreement and preserve the rest of the transcript", async () => {
  const source = "Block D, budget 75-100 lakh rupay.";
  const replies = ["75-80 lakh", "Block D, budget 75 se 80 lac."];
  assert.equal(
    await verifyBudget(source, async () => replies.shift()!),
    "Block D, budget 75-80 lakh rupay.",
  );
  const conflicting = ["75-80 lakh", "70-90 lakh"];
  const uncertain = await verifyBudget(source, async () =>
    conflicting.shift()!,
  );
  assert.equal(uncertain, "Block D, budget [budget unclear] rupay.");
  const lead = validate(uncertain, {
    plot: "",
    issues: [
      {
        kind: "lead",
        summary: "Enquiry",
        evidence: uncertain,
        values: [{ key: "block", value: "Block D" }],
      },
    ],
  }).issues[0];
  assert.equal(lead.details.block, "Block D");
  assert.ok(lead.clarify?.includes("max"));
  assert.equal(lead.details.max, undefined);
  assert.equal(lead.details.min, undefined);
  assert.equal(
    await verifyBudget("budget 4 million", async () => assert.fail()),
    "budget 4 million",
  );
  assert.equal(
    await verifyBudget("Budget 75 se usi lakh", async () => "75-80 lakh"),
    "Budget 75-80 lakh",
  );
});

test("two single-amount readings correct a spurious range without changing the block", async () => {
  const readings = ["46 lakh", "46 lac"];
  const text = await verifyBudget(
    "I want Block E, sorry, I meant Block F. My budget is 40-6 lakh rupees.",
    async () => readings.shift()!,
  );
  assert.equal(
    text,
    "I want Block E, sorry, I meant Block F. My budget is 46 lakh rupees.",
  );
  const i = validate(text, {
    plot: "",
    issues: [{ kind: "lead", summary: "Enquiry", evidence: text }],
  }).issues[0];
  assert.equal(i.details.max, "4600000");
  assert.equal(i.details.min, undefined);
  assert.equal(i.details.block, "Block F");
});
