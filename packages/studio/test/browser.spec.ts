import { readFile } from "node:fs/promises";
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
  await page.getByLabel("Expand PDF preview").click();
  await page.getByRole("dialog").getByLabel("Next PDF page").click();
  await expect(page.locator('canvas[aria-label="PDF page 2"]')).toBeVisible();
  await page.getByRole("dialog").getByLabel("Close").click();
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
test("Save PNG embeds the workflow and import recovers it offline", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".poster")).toBeVisible();
  await page.context().setOffline(true);
  const upload = page.locator("input[type=file][hidden]");
  await upload.setInputFiles({
    name: "picture.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: 1,
        definitions: [],
        root: {
          nodes: [
            {
              id: "source",
              type: "browser_png",
              values: {},
              position: { x: 0, y: 0 },
            },
            {
              id: "save",
              type: "save_png_v1",
              values: { workflow: "embedded", filename: "proof.png" },
              position: { x: 370, y: 0 },
            },
          ],
          cables: [
            {
              from: { node: "source", port: "image" },
              to: { node: "save", port: "image" },
            },
          ],
        },
      }),
    ),
  });
  await page.getByLabel("Import PNG").setInputFiles({
    name: "pixel.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await page.getByRole("button", { name: "Run", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByText("Download PNG").click();
  const png = await download;
  await upload.setInputFiles({
    name: png.suggestedFilename(),
    mimeType: "image/png",
    buffer: await readFile(await png.path()),
  });
  await expect(page.getByRole("tab", { name: /proof/ })).toBeVisible();
  await expect(page.locator(".aldente-card")).toHaveCount(2);
});
