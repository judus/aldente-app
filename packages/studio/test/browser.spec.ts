import { expect, test } from "@playwright/test";
test("run examples offline without a workflow API", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (req) => {
    if (
      ["fetch", "xhr", "eventsource"].includes(req.resourceType()) ||
      req.method() !== "GET"
    )
      requests.push(req.url());
  });
  await page.goto("/");
  await expect(page.locator(".poster")).toContainText("Atlantic");
  await page.context().setOffline(true);
  for (const [name, output] of [
    ["Sea to Sand", '[\n  "North",\n  "Sand",\n  "Atlantic",\n  "Sand"\n]'],
    ["Print shop", "120 CHF · Standard shipping"],
  ] as const) {
    await page.getByRole("button", { name: "Example workflows" }).click();
    await page.getByRole("dialog").getByText(name).click();
    await expect(
      page.getByRole("tab", { name: new RegExp(name) }),
    ).toBeVisible();
    for (const card of await page.locator(".aldente-card").all()) {
      await expect(card).toBeInViewport({ ratio: 0.99 });
    }
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.locator(".release pre").first()).toHaveText(output);
  }
  expect(requests).toEqual([]);
});
test("CV proof pauses before download and supports cancellation offline", async ({
  page,
}) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Example workflows" }).click();
  await page.context().setOffline(true);
  await page.getByText("CV Review", { exact: true }).click();
  const run = page.getByRole("button", { name: "Run", exact: true });
  await run.click();
  const next = page.getByRole("button", { name: "Continue", exact: true });
  await expect(next).toBeVisible();
  await expect(page.locator('canvas[aria-label="PDF page 1"]')).toBeVisible();
  await page.getByLabel("Next PDF page").click();
  await expect(page.locator('canvas[aria-label="PDF page 2"]')).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByLabel("Outputs", { exact: true }).click();
  await expect(page.getByText("Download PDF")).toHaveCount(0);
  await run.click();
  await next.click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  expect((await downloaded).suggestedFilename()).toMatch(
    /^Mira-Linden-.*\.pdf$/,
  );
  await expect(page.getByText("Download workflow JSON")).toBeVisible();
});
