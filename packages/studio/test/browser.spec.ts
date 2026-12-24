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
