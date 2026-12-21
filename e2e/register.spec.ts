import { test, expect } from "@playwright/test";
import { sample, examples } from "../shared";
test.beforeEach(async ({ request, page }) => {
  const login = await request.post("/api/login", {
    data: { password: "test-only" },
  });
  expect(login.ok()).toBeTruthy();
  await page.context().addCookies((await request.storageState()).cookies);
});
test("plot reply preserves staff rechecks through approval", async ({
  request,
}) => {
  const source = "Paid PKR 5000, transaction reference TX-8301";
  const { token } = await (
    await request.post("/api/send", { data: { source } })
  ).json();
  const latest = async () =>
    (await (await request.get("/api/inbox")).json()).find(
      (s: any) => s.source === source,
    ).issues[0];
  const draft = await latest();
  expect(draft.missing).toBe("plot");
  expect(
    (await request.post("/api/revise", { data: draft })).ok(),
  ).toBeTruthy();
  const q = await (
    await request.post("/api/thread", { data: { token } })
  ).json();
  expect(
    (
      await request.post("/api/reply", {
        data: { token, ...q, reference: "A-133" },
      })
    ).ok(),
  ).toBeTruthy();
  const ready = await latest();
  const approve = () =>
    request.post("/api/approve", {
      headers: { "x-review": "confirm" },
      data: { ...ready, plot: "A-133" },
    });
  const results = await Promise.all([approve(), approve()]);
  const outcomes = await Promise.all(results.map((r) => r.json()));
  expect(outcomes.filter((r) => r.inserted)).toHaveLength(1);
  const rows = await (await request.get("/api/records")).json();
  const matches = rows.filter((r: any) => r.reference === "TX-8301");
  expect(matches).toHaveLength(1);
  const row = matches[0];
  expect(row.audit.map((e: any) => e.action)).toEqual([
    "rechecked",
    "approved",
  ]);
});
test("two independent sessions exchange a question and file only on review", async ({
  page,
  browser,
  request,
}) => {
  const sender = await browser.newPage({
    viewport: { width: 375, height: 760 },
  });
  const records = async () => await (await request.get("/api/records")).json();
  const n = (await records()).length;
  await page.goto("/");
  await expect(page.getByText("Live inbox")).toBeVisible();
  await expect(page.getByText("New message")).toHaveCount(0);
  await expect(page.locator(".row")).toHaveCount(0);
  await sender.goto("http://127.0.0.1:3100/simulate");
  expect((await sender.request.get("/api/inbox")).status()).toBe(403);
  expect(
    (await sender.request.post("/api/approve", { data: {} })).status(),
  ).toBe(403);
  await sender.getByText("Use A-133 sample").click();
  await sender.getByText("Send message").click();
  await expect(sender.getByText(/reference number share/)).toBeVisible();
  await expect(page.locator(".row")).toHaveCount(2);
  await page.getByText("Review", { exact: true }).click();
  await expect(page.locator("mark")).toContainText("street light");
  await page.getByLabel("Summary").fill("Replace lamp outside A-133");
  expect(await records()).toHaveLength(n);
  await page.getByText("File complaint", { exact: true }).click();
  await expect(page.getByText("File dispute", { exact: true })).toBeDisabled();
  expect(await records()).toHaveLength(n + 1);
  await page.getByLabel("Summary").fill("Late charge under review");
  await sender.getByLabel("Payment reference").fill("TX-4321");
  await sender.getByText("Send reply").click();
  await expect(page.getByLabel("Payment reference from reply")).toHaveValue(
    "TX-4321",
  );
  await expect(page.getByLabel("Summary")).toHaveValue(
    "Late charge under review",
  );
  expect(await records()).toHaveLength(n + 1);
  await expect(page.getByText(/changed while you were editing/)).toBeVisible();
  await expect(page.getByText("File dispute", { exact: true })).toBeDisabled();
  await page.getByText("Recheck draft").click();
  await expect(page.getByLabel("Summary")).toHaveValue(
    "Late charge under review",
  );
  await page.getByText("File dispute", { exact: true }).click();
  await expect(sender.getByText("Conversation closed")).toBeVisible();
  await page.reload();
  await expect(page.locator(".row")).toHaveCount(0);
  await page.locator(".history").click();
  await expect(
    page.getByText("A-133 · Replace lamp outside A-133").first(),
  ).toBeVisible();
  expect(await records()).toHaveLength(n + 2);
  await sender.close();
});
test("sender cannot change a different thread, forge approval or duplicate filings", async ({
  request,
}) => {
  const { token } = await (
    await request.post("/api/send", { data: { source: sample } })
  ).json();
  const { plot, issues } = (await (await request.get("/api/inbox")).json()).at(
    -1,
  );
  expect(
    (
      await request.post("/api/reply", {
        data: { token: "invalid", reference: "TX-123" },
      })
    ).status(),
  ).toBe(400);
  const send = (data: object) =>
    request.post("/api/approve", { data, headers: { "x-review": "confirm" } });
  expect((await send({ ...issues[0], plot })).status()).toBe(400);
  expect((await send({ ...issues[1], plot: "D-42" })).status()).toBe(403);
  const data = { ...issues[0], plot, reference: "REF-124" };
  expect((await send(data)).status()).toBe(400);
  const question = await (
    await request.post("/api/thread", { data: { token } })
  ).json();
  await request.post("/api/reply", {
    data: { token, ...question, reference: "REF-124" },
  });
  data.version++;
  const simultaneous = await Promise.all([send(data), send(data)]);
  const outcomes = await Promise.all(simultaneous.map((r) => r.json()));
  expect(outcomes.map((x) => x.inserted).sort()).toEqual([false, true]);
  expect((await (await send(data)).json()).inserted).toBe(false);
  await send({ ...issues[1], plot });
});
test("mobile register fits and filters", async ({ page, request }) => {
  await request.post("/api/send", { data: { source: sample } });
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto("/");
  await expect(page.locator(".row")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await page.getByLabel("Department").selectOption("Finance");
  await expect(page.locator(".row")).toHaveCount(1);
});

test("Sales verifies the dealer, blocks the unavailable plot and persists corrected terms", async ({
  page,
  request,
}) => {
  for (const source of [examples.Booking, examples["Unavailable plot"]])
    expect(
      (await request.post("/api/send", { data: { source } })).ok(),
    ).toBeTruthy();
  await page.goto("/");
  await page.getByLabel("Department", { exact: true }).selectOption("Sales");
  await page.locator(".row").filter({ hasText: "A-119" }).click();
  await expect(page.getByText(/Plot is unavailable/)).toBeVisible();
  const held = (await (await request.get("/api/inbox")).json()).find(
    (s: { plot: string }) => s.plot === "A-119",
  );
  const denied = await request.post("/api/approve", {
    headers: { "x-review": "confirm" },
    data: { ...held.issues[0], plot: held.plot, blocked: "" },
  });
  expect(denied.status()).toBe(400);
  expect((await denied.json()).message).toMatch(/Plot is unavailable/);
  await expect(page.getByText("File record")).toBeDisabled();
  await page.getByText("Daily register").click();
  await page.locator(".row").filter({ hasText: "A-118" }).click();
  await expect(page.getByText(/Rehmat Estate · active/)).toBeVisible();
  await page.getByLabel("Price (PKR)").fill("45 lac");
  await page.getByText("Recheck draft").click();
  await expect(page.getByLabel("Price (PKR)")).toHaveValue("4500000");
  await page.getByText("Agent activity").click();
  await expect(page.getByText("Staff changes checked")).toBeVisible();
  await expect(page.getByText("Dealer found").first()).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("desktop.png"),
    fullPage: true,
  });
  await page.getByText("File record").click();
  await expect(page.getByText("Daily register")).toBeVisible();
  const rows = await (await request.get("/api/records")).json();
  expect(rows.find((r: any) => r.kind === "booking").summary).toContain(
    "price PKR 4500000",
  );
  expect(rows.find((r: any) => r.kind === "booking").details.price).toBe(
    "4500000",
  );
});
test("lead reply, rerouting and injection text cannot write without staff approval", async ({
  request,
}) => {
  const count = async () =>
    (await (await request.get("/api/records")).json()).length;
  const before = await count();
  const send = async (source: string) =>
    (await (await request.post("/api/send", { data: { source } })).json())
      .token;
  const inbox = async () => await (await request.get("/api/inbox")).json();
  const token = await send(examples["New lead"]);
  expect(
    (
      await request.post("/api/reply", { data: { token, reference: "bad" } })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/reply", {
        data: {
          token,
          ...(await (
            await request.post("/api/thread", { data: { token } })
          ).json()),
          reference: "0300-0000000",
        },
      })
    ).ok(),
  ).toBeTruthy();
  const lead = (await inbox()).find(
    (s: any) => s.source === examples["New lead"],
  ).issues[0];
  expect(lead.details.phone).toBe("03000000000");
  const unsupported = await request.post("/api/revise", {
    data: {
      ...lead,
      kind: "payment",
      details: { amount: "5000" },
      reference: "RC-24500",
    },
  });
  expect(unsupported.status()).toBe(400);
  expect((await unsupported.json()).message).toMatch(/deposit claim/);
  expect(lead.question).toBe("");
  expect(lead.sources.phone.origin).toBe("Reply");
  const budget = await request.post("/api/revise", {
    data: {
      ...lead,
      details: { ...lead.details, min: "60 lakh", max: "65 lakh" },
    },
  });
  expect(budget.ok()).toBeTruthy();
  const updated = await budget.json();
  expect(updated.summary).toContain(
    "budget from PKR 6000000 · up to PKR 6500000",
  );
  const filed = await request.post("/api/approve", {
    headers: { "x-review": "confirm" },
    data: { ...updated, plot: "" },
  });
  expect((await filed.json()).inserted).toBe(true);
  await send(examples.Payment);
  const payment = (await inbox()).find(
    (s: any) => s.source === examples.Payment,
  ).issues[0];
  const revised = await request.post("/api/revise", {
    data: { ...payment, kind: "promise" },
  });
  expect((await revised.json()).missing).toBe("owner");
  expect(await count()).toBe(before + 1);
});

test("receipt preview, duplicate reference and cleanup after staff filing", async ({
  page,
  browser,
  request,
}) => {
  const sender = await browser.newPage();
  await sender.goto("http://127.0.0.1:3100/simulate");
  await sender.getByText("Receipt sample").click();
  await sender.getByText("Send message").click();
  await expect(sender.getByText("Delivered to the office")).toBeVisible();
  const inbox = async () => await (await request.get("/api/inbox")).json();
  const sheet = (await inbox()).find((s: any) => s.media === "image");
  expect(sheet.source).toContain("DEMO-7281");
  expect(
    (
      await sender.request.post("/api/attachment", { data: { id: sheet.id } })
    ).status(),
  ).toBe(403);
  await page.goto("/");
  await page.getByText("Reported deposit", { exact: false }).first().click();
  await page.getByLabel("Enlarge receipt").click();
  await expect(page.getByAltText("Original attachment")).toBeVisible();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByText("150%")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByLabel("Amount (PKR)")).toHaveValue("125000");
  await expect(
    page.getByRole("textbox", { name: "Summary", exact: true }),
  ).toHaveJSProperty("readOnly", true);
  await page.getByLabel("Amount (PKR)").fill("19765");
  await expect(
    page.getByRole("textbox", { name: "Summary", exact: true }),
  ).toHaveValue("Reported deposit · verify PKR 19765");
  await page.getByText("Recheck draft").click();
  await expect(page.getByText("File record", { exact: true })).toBeEnabled();
  await page.getByText("File record").click();
  await expect(sender.getByText("Conversation closed")).toBeVisible();
  const record = (await (await request.get("/api/records")).json()).find(
    (r: any) => r.reference === "DEMO-7281",
  );
  expect(record.details.amount).toBe("19765");
  expect(record.summary).toBe("Reported deposit · verify PKR 19765");
  expect(
    (
      await request.post("/api/attachment", { data: { id: sheet.id } })
    ).status(),
  ).toBe(400);
  await request.post("/api/send", {
    data: { source: "", demo: "receipt" },
  });
  expect(
    (await inbox()).find((s: any) => s.media === "image").issues[0].blocked,
  ).toContain("already filed");
  const duplicate = (await inbox()).find((s: any) => s.media === "image");
  const before = (await (await request.get("/api/records")).json()).length;
  await page.reload();
  await page.getByText("Reported deposit", { exact: false }).first().click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Dismiss without filing" }).click();
  await expect
    .poll(async () => (await inbox()).some((s: any) => s.id === duplicate.id))
    .toBe(false);
  expect(
    (
      await request.post("/api/attachment", { data: { id: duplicate.id } })
    ).status(),
  ).toBe(400);
  expect((await (await request.get("/api/records")).json()).length).toBe(
    before,
  );
  await sender.close();
});
test("dismissal checks session and version and preserves independent issues", async ({
  request,
  browser,
}) => {
  const { token } = await (
    await request.post("/api/send", { data: { source: sample } })
  ).json();
  const list = async () => (await request.get("/api/inbox")).json();
  const sheet = (await list()).at(-1);
  const fee = sheet.issues.find((i: any) => i.kind === "fee");
  const data = { id: fee.id, version: fee.version };
  const headers = { "x-review": "confirm" };
  const sender = await browser.newContext();
  expect(
    (
      await sender.request.post("http://127.0.0.1:3100/api/dismiss", {
        headers,
        data,
      })
    ).status(),
  ).toBe(403);
  await sender.close();
  expect((await request.post("/api/dismiss", { data })).status()).toBe(400);
  expect(
    (
      await request.post("/api/dismiss", {
        headers,
        data: { ...data, version: data.version - 1 },
      })
    ).status(),
  ).toBe(400);
  expect(
    (await request.post("/api/dismiss", { headers, data })).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.post("/api/approve", {
        headers,
        data: { ...fee, plot: sheet.plot },
      })
    ).status(),
  ).toBe(400);
  const remaining = (await list()).find((s: any) => s.id === sheet.id).issues;
  expect(remaining.map((i: any) => i.kind)).toEqual(["light"]);
  const sibling = remaining[0];
  expect(
    (
      await request.post("/api/dismiss", {
        headers,
        data: { id: sibling.id, version: sibling.version },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    await (await request.post("/api/thread", { data: { token } })).json(),
  ).toEqual({ closed: true });
});
test("record a voice note, preview an upload and review the correction", async ({
  page,
  request,
}) => {
  await page.goto("/simulate");
  await page.getByText("Record voice").click();
  await expect(page.getByText(/Stop recording · 1s/)).toBeVisible();
  await page.getByText(/Stop recording/).click();
  await expect(page.locator("audio")).toBeVisible();
  await page.getByText(/Remove · Voice/).click();
  await page
    .getByLabel("Attachment", { exact: true })
    .setInputFiles("public/samples/deposit.png");
  await expect(page.getByAltText("Attached document")).toBeVisible();
  await page.getByText("Voice sample").click();
  await page.getByText("Send message").click();
  await expect(page.getByLabel("Contact number")).toBeVisible();
  await page.getByLabel("Contact number").fill("03000000000");
  await page.getByText("Send reply").click();
  await expect(page.getByText("Start another message")).toBeVisible();
  await page.goto("/");
  await page
    .locator(".row")
    .filter({ hasText: "Block D plot enquiry" })
    .click();
  await expect(page.locator("audio")).toBeVisible();
  const audio = page.locator("audio");
  await audio.evaluate(async (el: HTMLAudioElement) => {
    el.muted = true;
    await el.play();
  });
  await expect
    .poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime))
    .toBeGreaterThan(0);
  await audio.evaluate((el: HTMLAudioElement) => el.pause());
  await expect(page.locator("mark")).toContainText("block D");
  await expect(page.getByLabel("Block", { exact: true })).toHaveValue(
    "block D",
  );
});
test("upload body limit permits a full WAV and rejects forged image bytes", async ({
  request,
}) => {
  const data = (await import("node:fs"))
    .readFileSync("public/samples/enquiry.wav")
    .toString("base64");
  const send = (mime: string) =>
    request.post("/api/send", {
      data: { source: "", media: { mime, data } },
    });
  expect((await send("image/jpeg")).status()).toBe(400);
  expect((await send("audio/wav")).ok()).toBeTruthy();
});

test("same request is delivered once and stale replies cannot overwrite evidence", async ({
  request,
}) => {
  const requestId = crypto.randomUUID();
  const send = () =>
    request.post("/api/send", {
      data: { requestId, source: sample, offline: true },
    });
  const list = async () => await (await request.get("/api/inbox")).json();
  const before = (await list()).length;
  const [a, b] = await Promise.all([send(), send()]);
  const { token } = await a.json();
  expect(token).toBeTruthy();
  expect((await b.json()).token).toBe(token);
  const rows = await list();
  expect(rows.length).toBe(before + 1);
  const sheet = rows.at(-1);
  expect(sheet.mode).toBe("Gemini");
  const q = await (
    await request.post("/api/thread", { data: { token } })
  ).json();
  const reply = (reference: string) =>
    request.post("/api/reply", { data: { token, ...q, reference } });
  expect((await reply("923214455667")).status()).toBe(400);
  expect((await reply("REF-456")).ok()).toBeTruthy();
  expect((await reply("REF-457")).status()).toBe(400);
  const fee = (await list()).at(-1).issues.find((i: any) => i.kind === "fee");
  expect(fee.sources.reference).toEqual({ origin: "Reply", quote: "REF-456" });
  const badEdit = await request.post("/api/revise", {
    data: { ...fee, reference: "03214455667" },
  });
  expect(badEdit.status()).toBe(400);
  const approve = (data: object) =>
    request.post("/api/approve", {
      headers: { "x-review": "confirm" },
      data: { ...fee, plot: sheet.plot, ...data },
    });
  expect((await approve({ version: q.version })).status()).toBe(400);
  expect((await approve({ reference: "REF-789" })).status()).toBe(400);
  expect(
    (
      await request.post("/api/send", {
        data: { requestId, source: "Something else" },
      })
    ).status(),
  ).toBe(400);
});

test("search, status filters, evidence and keyboard review on a phone", async ({
  page,
  request,
}) => {
  await request.post("/api/send", { data: { source: examples.Promise } });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByLabel("Search register").fill("Zubair");
  await page.getByRole("button", { name: /^Waiting / }).click();
  await expect(page.locator(".row")).toHaveCount(0);
  await page.getByRole("button", { name: /^Ready / }).click();
  await expect(page.locator(".row")).toHaveCount(1);
  await page.locator(".row").press("Enter");
  await page.getByLabel("Amount (PKR)").focus();
  await expect(page.locator("mark")).toHaveText("1 lakh");
  await page.locator(".eventLog summary").press("Enter");
  await expect(page.getByText("Owner found")).toBeVisible();
  await expect(page.getByText("Dues found")).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("mobile.png"),
    fullPage: true,
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await page.getByLabel("Amount (PKR)").fill("99");
  await page.getByText("Discard edits").click();
  await expect(page.getByLabel("Amount (PKR)")).toHaveValue("100000");
  const events = (await (await request.get("/api/inbox")).json()).find(
    (s: any) => s.source === examples.Promise,
  ).activity;
  await expect(page.locator(".eventLog li")).toHaveCount(events.length);
  await page.getByLabel("Amount (PKR)").fill("95000");
  await page.route("**/api/revise", (route) => route.abort(), { times: 1 });
  await page.getByText("Recheck draft").click();
  await expect(page.getByText(/Connection interrupted/)).toBeVisible();
  await expect(page.getByLabel("Amount (PKR)")).toHaveValue("95000");
  await expect(page.getByText("File record", { exact: true })).toBeDisabled();
  await page.getByText("Recheck draft").click();
  await expect(page.getByText("File record", { exact: true })).toBeEnabled();
  await expect(page.getByLabel("Amount (PKR)")).toHaveValue("95000");
  await expect(
    page.getByRole("textbox", { name: "Summary", exact: true }),
  ).toHaveValue("Payment promise · PKR 95000");
  await page.getByText("File record", { exact: true }).click();
  await expect(page.getByText("Daily register")).toBeVisible();
  const promise = (await (await request.get("/api/records")).json()).find(
    (r: any) => r.kind === "promise",
  );
  expect(promise.summary).toBe("Payment promise · PKR 95000");
});
test("sender can recover after microphone denial or unsupported file", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: () =>
        Promise.reject(new DOMException("Denied", "NotAllowedError")),
    });
  });
  await page.goto("/simulate");
  await page.getByText("Record voice").click();
  await expect(page.getByText(/Microphone unavailable/)).toBeVisible();
  await page.getByLabel("Attachment", { exact: true }).setInputFiles({
    name: "test.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("hello"),
  });
  await expect(page.getByText(/Use JPEG/)).toBeVisible();
  await page.getByText("Use A-133 sample").click();
  await expect(page.getByText("Send message")).toBeEnabled();
});

test("sender correction updates the amount and approval refuses an inconsistent summary", async ({
  request,
}) => {
  const send = await request.post("/api/send", {
    data: { source: examples.Payment },
  });
  const { token } = await send.json();
  const inbox = async () =>
    (await (await request.get("/api/inbox")).json()).at(-1);
  const sheet = await inbox(),
    original = sheet.issues[0];
  const approve = async (data: object) =>
    request.post("/api/approve", {
      headers: { "x-review": "confirm" },
      data: { ...data, plot: sheet.plot },
    });
  const records = async () =>
    (await (await request.get("/api/records")).json()).length;
  const before = await records();
  expect(
    (
      await request.post("/api/revise", {
        data: { ...original, summary: "Paid PKR 123" },
      })
    ).status(),
  ).toBe(400);
  const cleared = await request.post("/api/revise", {
    data: { ...original, details: { ...original.details, amount: "" } },
  });
  expect((await cleared.json()).missing).toBe("amount");
  const q = await (
    await request.post("/api/thread", { data: { token } })
  ).json();
  expect(
    (
      await request.post("/api/reply", {
        data: { token, ...q, reference: "87,500.50" },
      })
    ).ok(),
  ).toBeTruthy();
  const next = (await inbox()).issues[0];
  expect(next.summary).toBe("Reported deposit · verify PKR 87500.5");
  expect(next.sources.amount.origin).toBe("Reply");
  expect((await approve({ ...next, summary: original.summary })).status()).toBe(
    400,
  );
  expect(await records()).toBe(before);
  expect((await approve(next)).ok()).toBeTruthy();
  expect(await records()).toBe(before + 1);
});

test("staff pages cannot be framed and the API rejects cross-site forms and oversized bodies", async ({
  request,
}) => {
  const response = await request.get("/");
  expect(response.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  const cross = await request.post("/api/logout", {
    headers: { "sec-fetch-site": "cross-site" },
    data: {},
  });
  expect(cross.status()).toBe(403);
  expect((await request.get("/api/inbox")).ok()).toBeTruthy();
  const type = await request.post("/api/send", {
    headers: { "content-type": "text/plain" },
    data: "{}",
  });
  expect(type.status()).toBe(415);
  const big = await request.post("/api/send", {
    data: { source: "x".repeat(7 * 1024 * 1024) },
  });
  expect(big.status()).toBe(413);
});

test("Finance can approve a vendor invoice without a plot or deposit", async ({
  request,
}) => {
  const source = "Invoice 5432 Acme Ltd Total USD 30.92";
  expect(
    (await request.post("/api/send", { data: { source } })).ok(),
  ).toBeTruthy();
  const sheet = (await (await request.get("/api/inbox")).json()).find(
    (s: any) => s.source === source,
  );
  const records = async () =>
    (await (await request.get("/api/records")).json()).filter(
      (r: any) => r.details.invoiceNo === "5432",
    );
  expect(await records()).toHaveLength(0);
  const response = await request.post("/api/approve", {
    headers: { "x-review": "confirm" },
    data: { ...sheet.issues[0], plot: sheet.plot },
  });
  expect(await response.json()).toMatchObject({ inserted: true });
  expect(await records()).toMatchObject([
    { kind: "invoice", plot: null, details: { printedTotal: "USD 30.92" } },
  ]);
});

test("unrouted messages need a staff route and recheck before filing", async ({
  request,
}) => {
  const source = "Please look into this for me.";
  expect(
    (await request.post("/api/send", { data: { source } })).ok(),
  ).toBeTruthy();
  const sheet = (await (await request.get("/api/inbox")).json()).find(
    (s: any) => s.source === source,
  );
  const issue = sheet.issues[0];
  expect(issue.kind).toBe("review");
  expect(issue.blocked).toContain("Choose a department");
  expect(
    (
      await request.post("/api/approve", {
        headers: { "x-review": "confirm" },
        data: { ...issue, plot: "" },
      })
    ).status(),
  ).toBe(400);
  const revised = await request.post("/api/revise", {
    data: { ...issue, kind: "light", summary: "Service request" },
  });
  expect(await revised.json()).toMatchObject({
    kind: "light",
    missing: "plot",
  });
});

test("staff can check and file a quoted general request without a fictitious plot", async ({
  page,
  request,
}) => {
  const source = "Please issue a gate pass for my mother.";
  expect(
    (await request.post("/api/send", { data: { source } })).ok(),
  ).toBeTruthy();
  await page.goto("/");
  await page.locator(".row").filter({ hasText: "Gate pass request" }).click();
  await expect(page.getByLabel("Request in sender’s words")).toHaveValue(
    source,
  );
  await expect(page.getByText(/Filing logs this request only/)).toBeVisible();
  await expect(page.locator(".eventStats")).toContainText("1 draft");
  await expect(page.locator(".eventStats")).toContainText("model time");
  await page.getByText("File record", { exact: true }).click();
  await expect(page.getByText("Daily register")).toBeVisible();
  const rows = await (await request.get("/api/records")).json();
  expect(rows.find((r: any) => r.kind === "serviceRequest")).toMatchObject({
    plot: null,
    details: { requestText: source },
  });
});
