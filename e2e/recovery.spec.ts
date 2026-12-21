import { test, expect } from "@playwright/test";
test("cold register offers sign in and recognizes an expired session from records", async ({
  page,
}) => {
  let warm = false;
  await page.route("**/api/inbox", (r) =>
    warm
      ? r.fulfill({ json: [] })
      : r.fulfill({
          status: 502,
          contentType: "application/json",
          body: "<!DOCTYPE html>Starting",
        }),
  );
  await page.route("**/api/records", (r) =>
    r.fulfill({ status: 403, json: { message: "Please sign in again." } }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Staff sign in" }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Connecting");
  warm = true;
  await expect(page.getByRole("status")).toHaveCount(0, { timeout: 8000 });
  await expect(page.getByLabel("Staff password")).toBeVisible();
});
test("simulator survives a gateway HTML error and retries with the same ID", async ({
  page,
}) => {
  const ids: string[] = [];
  await page.route("**/api/send", (r) => {
    ids.push(r.request().postDataJSON().requestId);
    return ids.length === 1
      ? r.fulfill({
          status: 502,
          contentType: "application/json",
          body: "<!DOCTYPE html>Gateway",
        })
      : r.fulfill({ status: 403, json: { message: "Please sign in again." } });
  });
  await page.goto("/simulate");
  await page.getByLabel("Message", { exact: true }).fill("Test message");
  await page.getByText("Send message", { exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "retry shortly",
  );
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(
    "Test message",
  );
  await page.getByText("Send message", { exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Sign in to the staff register",
  );
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBeTruthy();
  expect(ids[0]).toBe(ids[1]);
});
