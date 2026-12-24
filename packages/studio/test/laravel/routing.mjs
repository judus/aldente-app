import { expect } from "@playwright/test";
import { button, block, wire, importGraph } from "./graph.mjs";

export async function checkRouting(page) {
  const raise = block("raise", "raise_error", 0, 0, { message: "Test fault" });
  await importGraph(page, "Failure", [raise], []);
  const fault = page
    .locator(".aldente-card")
    .filter({ hasText: "Raise Error" });
  await fault.click({ button: "right", position: { x: 45, y: 15 } });
  await button(page, "Show onError").click();
  await expect(fault).toContainText("onError");
  await page.getByLabel("Break on exception").selectOption("unhandled");
  await button(page, "Queue").click();
  await expect(page.locator(".monitor")).toContainText("Unhandled");
  await button(page, "Continue").first().click();
  await expect(page.locator(".monitor")).toContainText("failed");
  await importGraph(
    page,
    "Recovery",
    [
      { ...raise, onError: true },
      block("details", "error_details", 370, 0),
      block("report", "output_text", 750, 0),
    ],
    [
      wire("raise", "onError", "details", "error"),
      wire("details", "message", "report", "text"),
    ],
  );
  await page.getByLabel("Break on exception").selectOption("all");
  await button(page, "Queue").click();
  await expect(page.locator(".monitor")).toContainText("RuntimeException");
  await expect(page.locator(".monitor")).toContainText("onError");
  await button(page, "Continue").first().click();
  await expect(page.locator(".monitor")).toContainText("completed with errors");
  await expect(page.locator(".monitor .release pre")).toHaveText("Test fault");
  await page.getByLabel("Break on exception").selectOption("never");

  await importGraph(
    page,
    "Branches",
    [
      block("text", "text", -360, 0, { text: "North" }),
      block("if", "if_else", 0, 0),
      block("upper", "case", 350, 0),
      block("lower", "case", 350, 240, { uppercase: false }),
      block("merge", "merge", 700, 90),
      block("out", "output_text", 1040, 90),
    ],
    [
      wire("text", "result", "if", "value"),
      wire("if", "true", "upper", "text"),
      wire("if", "false", "lower", "text"),
      wire("upper", "result", "merge", "a"),
      wire("lower", "result", "merge", "b"),
      wire("merge", "result", "out", "text"),
    ],
  );
  const decision = page
    .locator(".aldente-card")
    .filter({ hasText: "If / Else" });
  await expect(decision.getByLabel("Socket type")).toContainText(
    "Auto · string",
  );
  await button(page, "Queue").click();
  await expect(page.locator(".monitor .release pre")).toHaveText("NORTH");
  await expect(
    page.locator(".aldente-card [data-outcome=skipped]"),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: /Edit inputs/ })
    .first()
    .click();
  await button(page, "Add input").click();
  await expect(page.getByLabel("Remove row 1")).toBeDisabled();
  await page.getByLabel("Remove row 3").click();
  await page.getByLabel("Move up 2").click();
  await page.getByLabel("Label 1").fill("Lowercase");
  await button(page, "Apply").click();
  await expect(
    page.locator(".aldente-card").filter({ hasText: "Merge" }),
  ).toContainText("Lowercase");
  await decision.getByRole("switch").click();
  await button(page, "Queue").click();
  await expect(page.locator(".monitor .release pre")).toHaveText("north");
  await importGraph(
    page,
    "Choices",
    [
      block("key", "map", 0, 0),
      block("switch", "switch", 340, 0),
      block("out", "output_text", 700, 0),
    ],
    [
      wire("key", "result", "switch", "value"),
      wire("switch", "case_a", "out", "text"),
    ],
  );
  await page.getByRole("button", { name: /Edit cases/ }).click();
  await button(page, "Add case").click();
  await page.getByLabel("Label 1").fill("New label");
  await page.getByLabel("Match 3").fill("a");
  await button(page, "Apply").click();
  await expect(page.locator("dialog")).toContainText("unique matches");
  await page.getByLabel("Match 3").fill("third");
  await button(page, "Apply").click();
  await expect(
    page.locator(".aldente-card").filter({ hasText: "Switch" }),
  ).toContainText("New label");
  await page.getByRole("button", { name: /Edit mapping/ }).click();
  await page.getByLabel("Value 1").fill("Mapped");
  await button(page, "Apply").click();
  await button(page, "Queue").click();
  await expect(page.locator(".monitor .release pre")).toHaveText("Mapped");
}
