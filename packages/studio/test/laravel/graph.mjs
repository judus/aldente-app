import { expect } from "@playwright/test";

export const button = (page, name) =>
  page.getByRole("button", { name, exact: true });
export async function expose(page, names, index = 0) {
  await button(page, "Workflow interface").click();
  await page.getByLabel("Binding kind").selectOption("outputs");
  for (const name of names) {
    await page.getByLabel("Binding target").selectOption({ index });
    await page.getByLabel("Public name").fill(name);
    await button(page, "Expose").click();
    await expect(
      page.getByLabel("Remove " + name, { exact: true }),
    ).toBeVisible();
  }
  await button(page, "Close panel").click();
}
export async function importGraph(page, name, nodes, cables) {
  await page.locator("input[type=file]").setInputFiles({
    name: name + ".json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ format: 1, definitions: [], root: { nodes, cables } }),
    ),
  });
  await expect(page.getByRole("tab", { selected: true })).toContainText(name);
}
export const block = (id, type, x, y, values = {}) => ({
  id,
  type: type + "_v1",
  values,
  position: { x, y },
});
export const wire = (source, output, target, input) => ({
  from: { node: source, port: output },
  to: { node: target, port: input },
});
