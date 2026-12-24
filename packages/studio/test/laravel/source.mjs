import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { button, expose } from "./graph.mjs";

export async function checkSourceEditor(page, env) {
  await button(page, "New workflow").click();
  await button(page, "Node library").click();
  await button(page, "New PHP node").click();
  await page.getByLabel("Node name").fill("Wave Greeting");
  await button(page, "Open editor").click();
  const cm = page.locator(".cm-content");
  await expect(cm).toContainText("final class WaveGreeting");
  await button(page, "Save source").click();
  await expect(page.getByRole("dialog")).toContainText("Saved on server");
  const path = join(env.ALDENTE_NODE_DIRECTORY, "WaveGreeting.php");
  const original = readFileSync(path, "utf8");
  expect(original).toContain(
    "return ['result' => $context->getString('text')];",
  );
  await button(page, "Add to workflow").click();
  await expect(page.locator(".aldente-header")).toHaveText("Wave Greeting");
  await expose(page, ["answer"]);
  await button(page, "Queue").click();
  await expect(page.locator(".release pre")).toHaveText("Hello AlDente");
  await page.locator(".aldente-header").click({ button: "right" });
  await button(page, "Edit PHP source").click();
  async function replace(source) {
    await cm.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText(source);
    await page.keyboard.press("Control+s");
  }
  await replace(
    original.replace(
      "return ['result' => $context->getString('text')];",
      "return +;",
    ),
  );
  await expect(page.locator(".source-error")).toContainText("Line");
  expect(readFileSync(path, "utf8")).toBe(original);
  const modified = original.replace(
    "return ['result' => $context->getString('text')];",
    "return ['result' => strtoupper($context->getString('text'))];",
  );
  await replace(modified);
  await expect(page.getByRole("dialog")).toContainText("Saved on server");
  expect(readFileSync(path, "utf8").trim()).toBe(modified.trim());
  await button(page, "Done").click();
  await button(page, "Queue").click();
  await expect(page.locator(".release pre").first()).toHaveText(
    "HELLO ALDENTE",
  );
  await expect(page.locator("footer")).toContainText("Draft on server");
  await page.reload();
  await expect(page.locator(".aldente-header")).toHaveText("Wave Greeting");
  await button(page, "Node library").click();
  await button(page, "Edit WaveGreeting.php").click();
  await expect(cm).toContainText("strtoupper");
  writeFileSync(path, original);
  await replace(modified.replace("strtoupper", "strtolower"));
  await expect(page.locator(".source-error")).toContainText("changed on disk");
  expect(readFileSync(path, "utf8")).toBe(original);
  await page.keyboard.press("Escape");
  await button(page, "Discard").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await button(page, "New workflow").click();
  await button(page, "New PHP node").click();
  await page.getByLabel("Node name").fill("Repeat Text");
  await page.getByLabel("Starting point").selectOption("controls");
  await button(page, "Open editor").click();
  await button(page, "Save source").click();
  await button(page, "Add to workflow").click();
  const card = page.locator(".aldente-body");
  await card.getByLabel("Mode").selectOption("upper");
  await card.getByRole("slider", { name: "Copies" }).press("ArrowRight");
  await card.getByRole("slider", { name: "Spacing" }).press("ArrowRight");
  await expose(page, ["text", "length"]);
  await button(page, "Queue").click();
  await expect(page.locator(".release pre")).toHaveText([
    "ALDENTE  ALDENTE  ALDENTE",
    "25",
  ]);
  await expect(page.locator("footer")).toContainText("Draft on server");
  await page.reload();
  await expect(card.getByRole("slider", { name: "Copies" })).toHaveValue("3");
  await expect(card.getByRole("slider", { name: "Spacing" })).toHaveValue("2");
  await expect(card.getByLabel("Mode")).toHaveValue("upper");

  const input = page.locator('.in [aria-label="Text"]');
  await expect(input).toHaveCount(1);
  await expect(
    page.locator(".aldente-input-slot .in [aria-label=Text]"),
  ).toBeVisible();
  const wiredField = page.locator(".schema-field").filter({ has: input });
  const center = async (locator) =>
    locator.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return box.y + box.height / 2;
    });
  await expect(wiredField.locator("textarea")).toBeEnabled();
  expect(await center(input)).toBeCloseTo(await center(wiredField), 0);
  const localHeight = await wiredField.evaluate((el) => el.offsetHeight);
  await input.hover();
  await page.mouse.down();
  await page.mouse.move(475, 430, { steps: 10 });
  await page.mouse.up();
  await page
    .locator(".pop .entry")
    .filter({ hasText: "Wave Greeting" })
    .getByRole("button")
    .click();
  await expect(wiredField.locator("textarea")).toBeDisabled();
  expect(await wiredField.evaluate((el) => el.offsetHeight)).toBe(localHeight);
  await expect(wiredField.locator("textarea")).toHaveValue("AlDente");
  await expect(input).toHaveAttribute("data-connected", "true");
  await button(page, "Queue").click();
  await expect(page.locator(".release pre").first()).toHaveJSProperty(
    "textContent",
    "HELLO ALDENTE  HELLO ALDENTE  HELLO ALDENTE",
  );
  await input.click({ button: "right" });
  await expect(wiredField.locator("textarea")).toBeEnabled();
  await expect(
    page
      .locator(".aldente-card")
      .filter({ hasText: "Repeat Text" })
      .locator("textarea"),
  ).toHaveValue("AlDente");

  await button(page, "New workflow").click();
  await button(page, "Node library").click();
  await button(page, "New PHP node").click();
  await page.getByLabel("Node name").fill("Make Upper");
  await page.getByLabel("Starting point").selectOption("transform");
  await button(page, "Open editor").click();
  await button(page, "Save source").click();
  await button(page, "Add to workflow").click();
  await input.hover();
  await page.mouse.down();
  await page.mouse.move(475, 430, { steps: 10 });
  await page.mouse.up();
  await page
    .locator(".pop .entry")
    .filter({ hasText: "Wave Greeting" })
    .getByRole("button")
    .click();
  await expose(page, ["answer"]);
  await button(page, "Queue").click();
  await expect(page.locator(".release pre").first()).toHaveText(
    "HELLO ALDENTE",
  );
}
