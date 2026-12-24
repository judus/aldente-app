import { test, expect, type Page } from "@playwright/test";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const dialog = (p: Page) => p.getByRole("dialog", { name: "Settings" });

test.beforeEach(async ({ page: p }) => {
  await p.goto("/");
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await button(p, "Settings").click();
});

test("record, cancel, reject conflicts, and reset a shortcut across workflows", async ({
  page: p,
}) => {
  const assign = button(p, "Assign Toggle snapping");
  const snap = button(p, "Snap to grid");
  await expect(assign).toHaveText("Unassigned");
  await assign.click();
  await p.keyboard.press("Escape");
  await expect(dialog(p)).toBeVisible();
  await expect(assign).toHaveText("Unassigned");
  await assign.click();
  await p.keyboard.press("f");
  await expect(dialog(p).getByRole("alert")).toContainText(
    "already assigned to Fit selection or scene",
  );
  await expect(assign).toHaveText("Unassigned");
  await assign.click();
  await p.keyboard.press("g");
  await expect(button(p, "Change Toggle snapping G")).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(snap).toHaveAttribute("aria-pressed", "false");
  await expect(snap).toHaveAttribute("title", "Snap to grid · G");
  await p.keyboard.press("Shift+g");
  await expect(snap).toHaveAttribute("aria-pressed", "false");
  await p.keyboard.press("g");
  await expect(snap).toHaveAttribute("aria-pressed", "true");
  const title = p.getByLabel("Title", { exact: true });
  await title.fill("");
  await title.press("g");
  await expect(title).toHaveValue("g");
  await expect(snap).toHaveAttribute("aria-pressed", "true");
  await button(p, "New workflow").click();
  await p.keyboard.press("g");
  await expect(snap).toHaveAttribute("aria-pressed", "false");
  await p.reload();
  await expect(snap).toBeVisible();
  await p.keyboard.press("g");
  await expect(snap).toHaveAttribute("aria-pressed", "true");
  await button(p, "Settings").click();
  await button(p, "Reset Toggle snapping").click();
  await expect(assign).toHaveText("Unassigned");
  await p.keyboard.press("Escape");
  await p.keyboard.press("g");
  await expect(snap).toHaveAttribute("aria-pressed", "true");
});

test("change an alternate, clear a default, update hints and restore all", async ({
  page: p,
}) => {
  const filter = dialog(p).getByLabel("Search shortcuts");
  await filter.fill("Search nodes");
  await expect(button(p, "Assign Toggle snapping")).toHaveCount(0);
  await button(p, "Change Search nodes Ctrl+K").click();
  await p.keyboard.press("Control+Shift+k");
  await button(p, "Clear Search nodes Space").click();
  await filter.fill("fit");
  await button(p, "Change Fit selection or scene F").click();
  await p.keyboard.press("v");
  await p.keyboard.press("Escape");
  await expect(p.locator("footer")).toContainText("V to fit");
  await expect(button(p, "Add node")).toHaveAttribute(
    "title",
    "Add node · Ctrl+Shift+K",
  );
  await p.keyboard.press("Control+Shift+k");
  await expect(p.getByRole("dialog", { name: "Add node" })).toBeVisible();
  await p.keyboard.press("Escape");
  await button(p, "Settings").click();
  await button(p, "Reset all").click();
  await button(p, "Confirm reset").click();
  await p.keyboard.press("Escape");
  await expect(button(p, "Add node")).toHaveAttribute(
    "title",
    "Add node · Space or Ctrl+K",
  );
  await expect(p.locator("footer")).toContainText("F to fit");
});

test("settings and toolbar edit one canvas preference", async ({ page: p }) => {
  await button(p, "Canvas").click();
  await dialog(p).getByLabel("Enable snapping").check();
  await dialog(p).getByLabel("Node density").selectOption("dense");
  await dialog(p).getByLabel("Cable style").selectOption("straight");
  await dialog(p).getByLabel("Snap target").selectOption("guides");
  await p.keyboard.press("Escape");
  await expect(p.locator(".aldente-editor")).toHaveAttribute(
    "data-density",
    "dense",
  );
  await expect(button(p, "Snap to guides")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(p, "Snap to guides").click();
  await button(p, "Settings").click();
  await button(p, "Canvas").click();
  await expect(dialog(p).getByLabel("Enable snapping")).not.toBeChecked();
  await expect(dialog(p).getByLabel("Snap target")).toHaveValue("guides");
  await expect(dialog(p).getByLabel("Cable style")).toHaveValue("straight");
});

test("malformed saved shortcuts are reported and recoverable", async ({
  page: p,
}) => {
  await p.evaluate(() =>
    localStorage.setItem(
      "aldente.shortcuts",
      JSON.stringify({ snap: ["Mod+S"] }),
    ),
  );
  await p.reload();
  await button(p, "Settings").click();
  await expect(dialog(p).getByRole("alert")).toContainText(
    "Saved shortcuts could not be read",
  );
  await button(p, "Reset all").click();
  await button(p, "Confirm reset").click();
  await expect(dialog(p).getByRole("alert")).toHaveCount(0);
});
