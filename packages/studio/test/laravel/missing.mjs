import { expect } from "@playwright/test";
import { button } from "./graph.mjs";

// Simulate a host losing an implementation between sessions. PHP's own
// workspace tests exercise storage with the implementation absent on disk.
export async function checkMissingNodes(page) {
  await page.route("**/catalog", async (route) => {
    const response = await route.fetch();
    const catalog = await response.json();
    delete catalog.text_v1;
    await route.fulfill({ response, json: catalog });
  });
  await page.reload();
  const file = {
    format: 1,
    definitions: [],
    root: {
      nodes: [
        {
          id: "source",
          type: "text_v1",
          position: { x: 0, y: 0 },
          values: { text: "Preserved" },
        },
        {
          id: "out",
          type: "output_text_v1",
          position: { x: 400, y: 0 },
          values: {},
        },
      ],
      cables: [
        {
          from: { node: "source", port: "result" },
          to: { node: "out", port: "text" },
        },
      ],
    },
  };
  await page.locator("input[type=file]").setInputFiles({
    name: "Incomplete.aldente.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  });
  const card = page.locator(".aldente-card[data-warning]");
  await expect(card).toContainText("Missing node implementation");
  await expect(page.locator(".react-flow__edge")).toHaveCount(1);
  await expect(button(page, "Queue")).toBeDisabled();
  await expect(button(page, "Queue options")).toBeDisabled();
  await card.locator(".aldente-header").dblclick();
  await expect(page.locator(".stored-values")).toContainText("Preserved");
  await button(page, "Collapse text_v1").click();
  await page.keyboard.press("Control+s");
  await page.getByLabel("Workflow name").fill("Incomplete");
  await button(page.locator("dialog"), "Save").click();
  await expect(page.locator("footer")).toContainText("Saved on server");
  await page.reload();
  await expect(card).toHaveAttribute("data-collapsed", "true");
  await expect(card).toContainText("Missing node implementation");
  await expect(button(page, "Queue")).toBeDisabled();
  await page.unroute("**/catalog");
  await page.reload();
  await expect(button(page, "Queue")).toBeEnabled();
  await expect(card).toHaveCount(0);
  await button(page, "Expand Text").click();
  await expect(
    page
      .locator(".aldente-card")
      .getByLabel("Text", { exact: true })
      .filter({ visible: true })
      .first(),
  ).toHaveValue("Preserved");
  await expect(page.locator(".react-flow__edge")).toHaveCount(1);
}
