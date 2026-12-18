import { test, expect } from "@playwright/test";
import { sample, examples } from "../shared";
test.beforeEach(async ({ request, page }) => {
  await request.post("/api/login", { data: { password: "test-only" } });
  await page.request.post("/api/login", { data: { password: "test-only" } });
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
    await request.post("/api/send", { data: { source: sample, offline: true } })
  ).json();
  const [{ plot, issues }] = await (await request.get("/api/inbox")).json();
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
  await request.post("/api/reply", { data: { token, reference: "REF-124" } });
  data.version++;
  expect((await (await send(data)).json()).inserted).toBe(true);
  expect((await (await send(data)).json()).inserted).toBe(false);
  await send({ ...issues[1], plot });
});
test("mobile register fits and filters", async ({ page, request }) => {
  await request.post("/api/send", { data: { source: sample, offline: true } });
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
      (
        await request.post("/api/send", { data: { source, offline: true } })
      ).ok(),
    ).toBeTruthy();
  await page.goto("/");
  await page.getByLabel("Department", { exact: true }).selectOption("Sales");
  await page.locator(".row").filter({ hasText: "A-119" }).click();
  await expect(page.getByText(/Plot is unavailable/)).toBeVisible();
  await expect(page.getByText("File record")).toBeDisabled();
  await page.getByText("Daily register").click();
  await page.locator(".row").filter({ hasText: "A-118" }).click();
  await expect(page.getByText(/Rehmat Estate · active/)).toBeVisible();
  await page.getByLabel("Price (PKR)").fill("45 lac");
  await page.getByText("Recheck draft").click();
  await expect(page.getByLabel("Price (PKR)")).toHaveValue("4500000");
  await page.getByText("File record").click();
  await expect(page.getByText("Daily register")).toBeVisible();
  const rows = await (await request.get("/api/records")).json();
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
    (
      await (
        await request.post("/api/send", { data: { source, offline: true } })
      ).json()
    ).token;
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
        data: { token, reference: "0300-0000000" },
      })
    ).ok(),
  ).toBeTruthy();
  const lead = (await inbox()).find(
    (s: any) => s.source === examples["New lead"],
  ).issues[0];
  expect(lead.details.phone).toBe("03000000000");
  expect(lead.question).toBe("");
  await send(examples.Payment);
  const payment = (await inbox()).find(
    (s: any) => s.source === examples.Payment,
  ).issues[0];
  const revised = await request.post("/api/revise", {
    data: { ...payment, kind: "promise" },
  });
  expect((await revised.json()).missing).toBe("owner");
  expect(await count()).toBe(before);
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
  await page
    .getByText("Verify reported cash deposit", { exact: false })
    .first()
    .click();
  await page.getByLabel("Enlarge receipt").click();
  await expect(page.getByAltText("Original attachment")).toBeVisible();
  await page.getByText("Close", { exact: true }).click();
  await expect(page.getByLabel("Amount (PKR)")).toHaveValue("125000");
  await page.getByText("File record").click();
  await expect(sender.getByText("Conversation closed")).toBeVisible();
  expect(
    (
      await request.post("/api/attachment", { data: { id: sheet.id } })
    ).status(),
  ).toBe(400);
  await request.post("/api/send", {
    data: { source: "", demo: "receipt", offline: true },
  });
  expect(
    (await inbox()).find((s: any) => s.media === "image").issues[0].blocked,
  ).toContain("already filed");
  await sender.close();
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
      data: { source: "", offline: false, media: { mime, data } },
    });
  expect((await send("image/jpeg")).status()).toBe(400);
  expect((await send("audio/wav")).status()).toBe(503);
});
