import { expect, test } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/");
  await expect(page.locator(".wg-card")).toHaveCount(4);
  await expect(page.locator(".react-flow__edge")).toHaveCount(3);
});
test("live edits, history, persistence and remote output", async ({
  page: p,
}) => {
  const title = p.getByLabel("Title", { exact: true });
  await title.fill("Estuary");
  await expect(p.locator(".poster")).toContainText("Estuary");
  await p.getByTitle("Undo").click();
  await expect(title).toHaveValue("North\nAtlantic");
  await p.getByTitle("Redo").click();
  await p.reload();
  await expect(title).toHaveValue("Estuary");
  await p.getByRole("button", { name: "Run", exact: true }).click();
  await expect(p.locator(".artifact")).toContainText("Estuary");
  await p.getByLabel("View poster").click();
  const download = p.waitForEvent("download");
  await p.locator("dialog").getByText("Download SVG").click();
  expect((await download).suggestedFilename()).toBe("poster-1.svg");
});
test("extract, open, expose, override, duplicate and expand", async ({
  page: p,
}) => {
  await p
    .getByText("Text layer", { exact: true })
    .first()
    .click({ button: "right" });
  await p.getByText("Create composition", { exact: true }).click();
  await p.getByLabel("Composition name").fill("Typography");
  await p.getByRole("button", { name: "Create", exact: true }).click();
  await p.getByText("Edit composition").click();
  await expect(p.locator(".wg-card")).toHaveCount(1);
  await p.locator(".wg-header").dblclick();
  await p.locator(".public").filter({ hasText: "Title" }).click();
  await p.locator("nav").getByText("North Atlantic").click();
  await p.getByLabel("Close panel").click();
  await p.getByLabel("Title", { exact: true }).fill("Baltic");
  await expect(p.locator(".poster")).toContainText("Baltic");
  await p
    .locator(".wg-header")
    .getByText("Typography")
    .or(p.locator(".wg-header").filter({ hasText: "Typography" }))
    .click({ button: "right" });
  await p.locator(".pop").getByText("Duplicate").click();
  await expect(p.locator(".wg-card")).toHaveCount(5);
  await p.locator(".wg-card.chosen .wg-header").click({ button: "right" });
  await p.getByText("Expand instance").click();
  await expect(
    p.locator(".wg-header").filter({ hasText: "Text layer" }),
  ).toHaveCount(1);
});
