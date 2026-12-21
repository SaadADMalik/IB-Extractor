import assert from "node:assert/strict";
import test from "node:test";
import { extract, validate } from "./extract";
import { generate } from "./gemini";
import { transcribe, exampleMedia } from "./media";
import { database } from "./db";
import { review } from "./review";
import { sample } from "../shared";

test("exact presets require a key, including audio and receipts", async (t) => {
  const key = process.env.GEMINI_API_KEY;
  t.after(() => {
    if (key) process.env.GEMINI_API_KEY = key;
    else delete process.env.GEMINI_API_KEY;
  });
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(extract(sample), /not configured/);
  for (const k of ["voice", "receipt"] as const)
    await assert.rejects(transcribe(await exampleMedia(k)), /not configured/);
});

test("provider failures are bounded, explicit and never converted to drafts", async (t) => {
  const key = process.env.GEMINI_API_KEY;
  t.after(() => {
    if (key) process.env.GEMINI_API_KEY = key;
    else delete process.env.GEMINI_API_KEY;
  });
  process.env.GEMINI_API_KEY = "test";
  let status = 429;
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    if (status === 0) throw new DOMException("timeout", "TimeoutError");
    if (status === 200) return new Response("bad json");
    return new Response(null, { status });
  });
  await assert.rejects(extract(sample), /429/);
  assert.equal(calls, 1);
  status = 503;
  await assert.rejects(generate("plan", {}), /503/);
  assert.equal(calls, 3);
  status = 0;
  await assert.rejects(extract(sample), /connection|timeout/);
  assert.ok(calls <= 5);
  status = 200;
  await assert.rejects(extract(sample), /incomplete/);
});

test("only full source values survive and conflicting alternatives request clarification", async () => {
  const db = await database("", "memory://");
  try {
    const source =
      "5 or 8 marla, Block D, budget 60 to 65 lakh, call 03000000000";
    const lead = validate(source, {
      plot: "",
      issues: [
        {
          kind: "lead",
          summary: "Lead",
          evidence: source,
          values: [
            { key: "phone", value: "03000000000" },
            { key: "size", value: "5" },
            { key: "client", value: "lock" },
          ],
        },
      ],
    }).issues[0];
    assert.equal(lead.details.client, undefined);
    assert.equal(lead.details.size, undefined);
    assert.deepEqual(lead.sources?.min, {
      origin: "Message",
      quote: "60 to 65 lakh",
    });
    const checked = await review(db, "", {
      ...lead,
      id: "a",
      version: 1,
      checks: [],
    });
    assert.equal(checked.missing, "size");
    const paid = "A-133 deposit PKR 10000 or 20000";
    const issue = validate(paid, {
      plot: "A-133",
      issues: [
        {
          kind: "payment",
          summary: "Paid",
          evidence: paid,
          reference: "A-133",
          values: [{ key: "amount", value: "10000" }],
        },
      ],
    }).issues[0];
    assert.equal(issue.details.amount, undefined);
    assert.equal(issue.reference, "");
    assert.equal(
      (await review(db, "A-133", { ...issue, id: "b", version: 1, checks: [] }))
        .missing,
      "amount",
    );
  } finally {
    await db.close();
  }
});

test("an amount cannot be extracted from a plot or a reference number", () => {
  const source = "Plot A-133 deposit ref TX-9000";
  for (const value of ["133", "9000"]) {
    const i = validate(source, {
      plot: "A-133",
      issues: [
        {
          kind: "payment",
          evidence: source,
          summary: "Paid",
          values: [{ key: "amount", value }],
        },
      ],
    }).issues[0];
    assert.equal(i.details.amount, undefined);
  }
});

test("a hyphenated budget keeps both endpoints and its original evidence", () => {
  const source = "Budget 60-65 lakh";
  const lead = validate(source, {
    plot: "",
    issues: [{ kind: "lead", summary: "Budget", evidence: source }],
  }).issues[0];
  assert.deepEqual(lead.details, { min: "6000000", max: "6500000" });
  assert.equal(lead.sources?.max?.quote, "60-65 lakh");
});

test("oversized lists of model fields are rejected locally", () => {
  const source = "I want a plot";
  assert.throws(
    () =>
      validate(source, {
        plot: "",
        issues: [
          {
            kind: "lead",
            summary: "Lead",
            evidence: source,
            values: Array(33).fill({ key: "block", value: "plot" }),
          },
        ],
      }),
    /read the result/,
  );
});

test("Urdu size keeps original digits and does not guess between alternatives", () => {
  const parse = (
    source: string,
    values: { key: string; value: string }[] = [],
  ) =>
    validate(source, {
      plot: "",
      issues: [{ kind: "lead", summary: "Enquiry", evidence: source, values }],
    }).issues[0];
  const lead = parse("پلاٹ ۱۲ مرلے کا چاہیے۔");
  assert.equal(lead.details.size, "12");
  assert.equal(lead.sources?.size?.quote, "۱۲ مرلے");
  assert.equal(parse("۷ مرلہ پلاٹ چاہیے").details.size, "7");
  const unclear = parse("۴ یا ۶ مرلے کا پلاٹ چاہیے", [
    { key: "size", value: "۶ مرلے" },
  ]);
  assert.equal(unclear.details.size, undefined);
  assert.ok(unclear.clarify?.includes("size"));
});

test("a timed out Gemini attempt gets a fresh signal for its single retry", async (t) => {
  const previous = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test";
  t.after(() => {
    if (previous) process.env.GEMINI_API_KEY = previous;
    else delete process.env.GEMINI_API_KEY;
  });
  let attempts = 0;
  const controller = new AbortController();
  t.mock.method(AbortSignal, "timeout", () =>
    attempts === 0 ? controller.signal : new AbortController().signal,
  );
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      attempts++;
      if (attempts === 1) {
        controller.abort();
        throw new DOMException("timeout", "TimeoutError");
      }
      assert.equal(init.signal?.aborted, false);
      return Response.json({
        candidates: [{ content: { parts: [{ text: "OK" }] } }],
      });
    },
  );
  assert.equal((await generate("plan", {})).parts[0].text, "OK");
  assert.equal(attempts, 2);
});
