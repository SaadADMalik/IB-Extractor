import test from "node:test";
import assert from "node:assert/strict";
import { normalize, problem } from "../shared";
import { isPaymentCommitment } from "./intake";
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
test("a historical invoice becomes a Finance draft, never a payment or promise", () => {
  const source =
    "Bought of Allentown Crockery Co.\nDEC 6 1897\n4 13 16 00\nRecd Payment\n" +
    delivery;
  const result = validate(source, {
    plot: "",
    issues: [
      {
        kind: "invoice",
        summary: "Vendor bill",
        evidence: "Bought of Allentown Crockery Co.",
      },
      promise,
    ],
  });
  assert.deepEqual(
    result.issues.map((i) => i.kind),
    ["invoice"],
  );
  assert.deepEqual(result.issues[0].details, {});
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

test("recover lead fields from the source, never from summaries", () => {
  function lead(source: string) {
    return validate(source, {
      plot: "",
      issues: [
        { kind: "lead", summary: "10 marla, 75 to 80 lakh", evidence: source },
      ],
    }).issues[0].details;
  }
  assert.deepEqual(lead("10 marle ka plot, budget 75 se 80 lac"), {
    size: "10",
    min: "7500000",
    max: "8000000",
  });
  assert.deepEqual(lead("5 marla plot. Budget is four million rupees."), {
    size: "5",
    max: "4000000",
  });
  assert.deepEqual(lead("Budget 4 million rupees"), { max: "4000000" });
  assert.deepEqual(lead("Budget 75 se [?] lakh"), {});
  assert.deepEqual(lead("Budget USD 4 million"), {});
  assert.deepEqual(lead("Budget 75 to 80 lakh USD"), {});
  assert.deepEqual(lead("I want a plot"), {});
});
test("Roman Urdu promises support literal number words and reject foreign amounts", () => {
  for (const value of ["aik lakh", "ek lac", "one lakh", "ایک لاکھ"])
    assert.equal(normalize("amount", value), "100000");
  function promise(source: string) {
    return validate(source, {
      plot: "",
      issues: [{ kind: "promise", summary: "Commitment", evidence: source }],
    }).issues[0].details.amount;
  }
  assert.equal(
    promise("25 December tak aik lakh rupay jama karne ka wada kiya hai"),
    "100000",
  );
  assert.equal(promise("I will pay USD four million tomorrow"), undefined);
  assert.equal(promise("I will pay one lakh or two lakh tomorrow"), undefined);
});
test("independent service complaints require distinct verified evidence", () => {
  const water = "gali mein pani khada hai",
    light = "street light band hai";
  const complaint = (evidence: string) => ({
    kind: "light",
    summary: "Service complaint",
    evidence,
  });
  const check = (a: string, b: string) =>
    validate(water + " aur " + light, {
      plot: "",
      issues: [complaint(a), complaint(b)],
    });
  assert.deepEqual(
    check(water, light).issues.map((i) => i.evidence),
    [water, light],
  );
  assert.throws(() => check(water, water));
  assert.throws(() => check(water, "broken pipe"));
});
test("keep an explicit possession request when model fields are empty", () => {
  const read = (source: string) =>
    validate(source, {
      plot: "",
      issues: [
        { kind: "transfer", summary: "Property request", evidence: source },
      ],
    }).issues[0].details.request;
  assert.equal(read("Please arrange possession of D-42"), "possession");
  assert.equal(read("Transfer or possession of D-42?"), undefined);
});

test("booking sizes and installment terms become numeric fields", () => {
  const source = "Reserve A-119. Five marla. Balance over 30 months.";
  for (const values of [
    [],
    [
      { key: "size", value: "Five marla" },
      { key: "months", value: "30 months" },
    ],
  ]) {
    const result = validate(source, {
      plot: "A-119",
      issues: [
        { kind: "booking", summary: "Reserve", evidence: source, values },
      ],
    });
    assert.deepEqual(result.issues[0].details, { size: "5", months: "30" });
  }
  assert.equal(normalize("months", "3 saal"), "36");
  assert.equal(normalize("size", "7.5 marla"), "7.5");
});

test("hazaar keeps its multiplier and triggers the outstanding dues check", async () => {
  const db = await database("", "memory://");
  try {
    for (const unit of ["hazar", "hazaar", "thousand"]) {
      const source =
        "A-133 ki owner Amna Khan ne wada kiya hai ke 14 February tak 65 " +
        unit +
        " rupay jama karengi.";
      const i = validate(source, {
        plot: "A-133",
        issues: [
          {
            kind: "promise",
            summary: "Promise",
            evidence: source,
            values: [
              { key: "amount", value: "65" },
              { key: "owner", value: "Amna Khan" },
              { key: "date", value: "14 February" },
            ],
          },
        ],
      }).issues[0];
      assert.equal(i.details.amount, "65000");
      const checked = await review(db, "A-133", {
        ...i,
        id: "holdout",
        checks: [],
        version: 1,
      });
      assert.match(checked.blocked, /exceeds/);
      assert.equal(checked.missing, "");
    }
  } finally {
    await db.close();
  }
});

test("use corrected marla size without guessing between alternatives", () => {
  function size(source: string, prior = "") {
    return validate(source, {
      plot: "",
      issues: [
        {
          kind: "lead",
          summary: "Enquiry",
          evidence: source,
          values: prior ? [{ key: "size", value: prior }] : [],
        },
      ],
    }).issues[0].details.size;
  }
  const correction =
    "Mujhe pehle 5 marle ka plot chahiye tha, ab 8 marle ka chahiye.";
  assert.equal(size(correction), "8");
  assert.equal(size(correction, "5"), "8");
  assert.equal(size("Five marla, sorry, eight marla."), "8");
  assert.equal(size("5 marla or 8 marla?"), undefined);
  assert.equal(size("5 or 8 marla?"), undefined);
});

test("compact plot normalized without overriding the model route", () => {
  const source =
    "mere plot A122 pe kuch log chori karne aye the, maine pakarne laga lekin wo bhaag gaye";
  const result = validate(source, {
    plot: "A-122",
    issues: [{ kind: "light", summary: "Security concern", evidence: source }],
  });
  assert.equal(
    validate(source, { plot: "", issues: [] }).issues[0].kind,
    "review",
  );
  assert.equal(result.plot, "A-122");
  assert.equal(result.issues[0].kind, "light");
  assert.equal(result.issues[0].evidence, source);
});
test("an invoice needs no plot, preserves currency and can be filed only after review", async () => {
  const source = "Invoice No. A-133\nAcme Ltd\nTotal 30.92 USD";
  const {
    plot,
    issues: [i],
  } = validate(source, {
    plot: "A-133",
    issues: [
      {
        kind: "invoice",
        summary: "Review",
        evidence: "Acme Ltd",
        values: [
          { key: "vendor", value: "Acme Ltd" },
          { key: "printedTotal", value: "30.92 USD" },
          { key: "invoiceNo", value: "Invoice No." },
        ],
      },
    ],
  });
  assert.equal(plot, "");
  assert.deepEqual(i.details, {
    vendor: "Acme Ltd",
    printedTotal: "30.92 USD",
  });
  const db = await database("", "memory://");
  try {
    const draft = await review(db, plot, {
      ...i,
      id: "invoice",
      checks: [],
      version: 1,
    });
    assert.ok(!draft.missing && !draft.blocked);
    assert.deepEqual(await db.query("SELECT * FROM filings"), []);
  } finally {
    await db.close();
  }
});
