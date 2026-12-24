import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/");
  await expect(page.locator(".aldente-card")).toHaveCount(4);
  await expect(page.locator(".react-flow__edge")).toHaveCount(3);
});
test("live edits, history, persistence and local output", async ({
  page: p,
}) => {
  const title = p.getByLabel("Title", { exact: true });
  await title.fill("Estuary");
  await expect(p.locator(".poster")).toContainText("Estuary");
  await p.getByTitle("Undo").click();
  await expect(title).toHaveValue("North\nAtlantic");
  await p.getByTitle("Redo").click();
  await expect(title).toHaveValue("Estuary");
  await expect(p.locator("footer")).toContainText("Draft stored locally");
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
  await expect(p.locator(".aldente-card")).toHaveCount(1);
  await p.locator(".aldente-header").dblclick();
  await p.locator(".public").filter({ hasText: "Title" }).click();
  await p.locator("nav").getByText("North Atlantic").click();
  await p.getByLabel("Close inspector").click();
  await p.getByLabel("Title", { exact: true }).fill("Baltic");
  await expect(p.locator(".poster")).toContainText("Baltic");
  await p
    .locator(".aldente-header")
    .filter({ hasText: "Typography" })
    .click({ button: "right" });
  await p.locator(".pop").getByText("Duplicate").click();
  await expect(p.locator(".aldente-card")).toHaveCount(5);
  await p
    .locator(".aldente-card.chosen .aldente-header")
    .click({ button: "right" });
  await p.getByText("Expand instance").click();
  await expect(
    p.locator(".aldente-header").filter({ hasText: "Text layer" }),
  ).toHaveCount(1);
});
test("fits the entire scene and navigates with the camera", async ({
  page: p,
}) => {
  for (const n of await p.locator(".aldente-card").all())
    await expect(n).toBeInViewport({ ratio: 0.99 });
  await p.getByTitle("Zoom in").click();
  await expect(p.locator(".camera")).toContainText("125%");
  await p.getByTitle("Fit graph").click();
  await expect(p.locator(".camera")).toContainText("100%");
});
test("unplug, wire from either side and reject a mismatched replacement", async ({
  page: p,
}) => {
  const sink = p.locator('.in [aria-label="Text layer"]');
  const source = p.locator('.out [aria-label="Type"]');
  const count = p.locator(".react-flow__edge");
  await sink.click({ button: "right" });
  await expect(count).toHaveCount(2);
  await expect(p.locator(".poster")).not.toContainText("Atlantic");
  await sink.click();
  await source.click();
  await expect(count).toHaveCount(3);
  await expect(p.locator(".poster")).toContainText("Atlantic");
  await p.locator('.out [aria-label="Waves"]').dragTo(sink);
  await expect(p.getByRole("alert")).toContainText("Incompatible");
  await expect(p.locator(".poster")).toContainText("Atlantic");
  await p.keyboard.press("Escape");
  await sink.click({ button: "right" });
  await source.dragTo(sink);
  await expect(count).toHaveCount(3);
});
test("move selected group as one edit and preserve the selection", async ({
  page: p,
}) => {
  const a = p.locator(".aldente-header").first(),
    b = p.locator(".aldente-header").nth(1);
  await a.click();
  await b.click({ modifiers: ["Shift"] });
  await expect(p.locator(".chosen")).toHaveCount(2);
  const before = await a.boundingBox();
  const second = await b.boundingBox();
  if (!before || !second) throw Error("Header missing");
  await p.mouse.move(before.x + 50, before.y + 20);
  await p.mouse.down();
  await p.mouse.move(before.x + 100, before.y + 55, { steps: 8 });
  await p.mouse.up();
  const after = await a.boundingBox();
  if (!after) throw Error("Missing moved header");
  const distance = after.x - before.x;
  expect(distance).toBeGreaterThan(35);
  await expect
    .poll(async () => (await b.boundingBox())?.x)
    .toBeCloseTo(second.x + distance, 0);
  await p.getByTitle("Undo").click();
  await expect
    .poll(async () => (await a.boundingBox())?.x)
    .toBeCloseTo(before.x, 0);
  await expect
    .poll(async () => (await b.boundingBox())?.x)
    .toBeCloseTo(second.x, 0);
});
test("node search, fanout, removal and import failure are non-destructive", async ({
  page: p,
}) => {
  await p.getByLabel("Add node").click();
  await p.getByLabel("Search nodes").fill("print");
  await p.getByLabel("Search nodes").press("Enter");
  await p.getByLabel("Close panel").click();
  await expect(p.locator(".aldente-card")).toHaveCount(5);
  await p
    .locator('.out [aria-label="Type"]')
    .dragTo(p.locator('.chosen .in [aria-label="Text layer"]'));
  await expect(p.locator(".react-flow__edge")).toHaveCount(4);
  await p
    .locator('.chosen .in [aria-label="Text layer"]')
    .click({ button: "right" });
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
  await expect(p.locator('.out [aria-label="Type"]')).toHaveAttribute(
    "data-connected",
    "true",
  );
  await expect(
    p.locator('.chosen .in [aria-label="Text layer"]'),
  ).toHaveAttribute("data-connected", "false");
  expect(
    await p
      .locator(".aldente-port")
      .evaluateAll((ports) =>
        ports.every(
          (port) => getComputedStyle(port, "::before").content === "none",
        ),
      ),
  ).toBe(true);
  await p.getByTitle("Remove", { exact: true }).click();
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await p.locator("[type=file]").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(p.getByRole("alert")).toContainText("Invalid workflow");
  await expect(p.locator(".poster")).toContainText("Atlantic");
});
test("compose multiple sources, nest, round trip through JSON and execute", async ({
  page: p,
}) => {
  const headers = p.locator(".aldente-header");
  await headers.filter({ hasText: "Palette" }).click();
  await headers
    .filter({ hasText: "Wave field" })
    .click({ modifiers: ["Shift"] });
  async function group(name: string) {
    await p.getByTitle("Create composition").click();
    await p.getByLabel("Composition name").fill(name);
    await p.getByRole("button", { name: "Create", exact: true }).click();
  }
  await group("Background");
  await expect(headers).toHaveCount(3);
  await group("Scene");
  await expect(p.locator(".poster circle")).toHaveCount(1);
  await p.getByLabel("Workflow", { exact: true }).click();
  const event = p.waitForEvent("download");
  await p.getByText("Export JSON").click();
  const file = await event;
  expect(file.suggestedFilename()).toBe("North Atlantic.aldente.json");
  const path = await file.path();
  await p.getByText("New workflow").click();
  await expect(headers).toHaveCount(0);
  await p.locator("[type=file]").setInputFiles({
    name: file.suggestedFilename(),
    mimeType: "application/json",
    buffer: await readFile(path),
  });
  await expect(p.getByRole("tab")).toHaveCount(3);
  await expect(headers.filter({ hasText: "Scene" })).toHaveCount(1);
  await p.getByRole("button", { name: "Run", exact: true }).click();
  await expect(p.locator(".artifact .poster circle")).toHaveCount(1);
  await p.getByLabel("Close panel").click();
  await headers.filter({ hasText: "Scene" }).dblclick();
  await headers.filter({ hasText: "Background" }).dblclick();
  await expect(headers).toHaveCount(2);
  await p.locator("nav").getByText("North Atlantic 2").click();
  await expect(headers).toHaveCount(3);
});

async function dropCable(
  p: Page,
  selector: string,
  x: number,
  y: number,
  cancel = false,
) {
  const start = await p.locator(selector).first().boundingBox();
  if (!start) throw Error("Missing origin socket");
  await p.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await p.mouse.down();
  await p.mouse.move(x, y, { steps: 8 });
  if (cancel) await p.keyboard.press("Escape");
  await p.mouse.up();
}
const outType = '.out [aria-label="Type"]';
const inText = '.in [aria-label="Text layer"]';
test("search by shortcut, keyboard navigation, Escape and editing text", async ({
  page: p,
}) => {
  await p.keyboard.press("Space");
  const modal = p.getByRole("dialog", { name: "Add node" });
  await expect(modal.getByLabel("Search nodes")).toBeFocused();
  await expect(
    modal.locator(".entry").filter({ hasText: "Palette" }),
  ).toHaveCount(1);
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  await expect(p.locator(".chosen .aldente-header")).toHaveText("Palette");
  await p.keyboard.press("Control+k");
  await expect(modal).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  const title = p.getByLabel("Title", { exact: true });
  await title.fill("One");
  await title.press("Space");
  await expect(title).toHaveValue("One ");
  await expect(modal).toHaveCount(0);
});
test("empty output drop adds a compatible sink and its cable as one edit", async ({
  page: p,
}) => {
  await dropCable(p, outType, 910, 190);
  const picker = p.locator(".pop");
  await expect(picker.locator(".entry")).toHaveCount(2);
  await expect(picker.locator(".entry")).toContainText([
    "Print preview",
    "For EachReturn",
  ]);
  await expect(picker.getByLabel("Search nodes")).toBeFocused();
  await p.keyboard.press("Enter");
  await expect(p.locator(".chosen .poster")).toContainText("Atlantic");
  await expect(p.locator(".react-flow__edge")).toHaveCount(4);
  await p.getByTitle("Undo").click();
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
});
test("reverse drop preserves the occupied input until selection and supports undo", async ({
  page: p,
}) => {
  await dropCable(p, inText, 540, 220);
  const picker = p.locator(".pop");
  await expect(picker.locator(".entry")).toHaveCount(2);
  await expect(picker.locator(".entry")).toContainText([
    "Text layer",
    "For EachSend",
  ]);
  await p.keyboard.press("Escape");
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await expect(p.locator(outType)).toHaveAttribute("data-connected", "true");
  await dropCable(p, inText, 540, 220);
  await picker.getByRole("button", { name: "Text layer Type" }).click();
  await expect(p.locator(".aldente-card")).toHaveCount(5);
  await expect(p.locator(outType).first()).toHaveAttribute(
    "data-connected",
    "false",
  );
  await expect(p.locator(".chosen " + outType)).toHaveAttribute(
    "data-connected",
    "true",
  );
  await p.getByTitle("Undo").click();
  await expect(p.locator(outType)).toHaveAttribute("data-connected", "true");
});
test("cancelled drag and a release over a node never open search", async ({
  page: p,
}) => {
  await dropCable(p, outType, 910, 190, true);
  await expect(p.locator(".pop")).toHaveCount(0);
  await dropCable(p, outType, 690, 220);
  await expect(p.locator(".pop")).toHaveCount(0);
});
test("a composition with two compatible inputs gives an explicit choice", async ({
  page: p,
}) => {
  const pos = { x: 0, y: 0 };
  const preview = (id: string) => ({
    type: "print",
    position: pos,
    id,
    values: {},
  });
  const project = {
    format: 1,
    root: {
      nodes: [{ type: "text", position: pos, id: "source", values: {} }],
      cables: [],
    },
    definitions: [
      {
        id: "pair",
        name: "Print pair",
        inputs: ["left", "right"].map((id) => ({
          id,
          target: { node: id, port: "text" },
        })),
        outputs: [],
        parameters: [],
        graph: { nodes: [preview("left"), preview("right")], cables: [] },
      },
    ],
  };
  await p.locator("[type=file]").setInputFiles({
    name: "pair.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await expect(p.locator(".aldente-card")).toHaveCount(1);
  await dropCable(p, outType, 1120, 250);
  const picker = p.locator(".pop");
  await picker.getByLabel("Search nodes").fill("pair");
  await expect(picker.locator(".entry")).toHaveCount(2);
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  await expect(p.locator(".chosen .in [data-handleid=right]")).toHaveAttribute(
    "data-connected",
    "true",
  );
  await expect(p.locator(".chosen .in [data-handleid=left]")).toHaveAttribute(
    "data-connected",
    "false",
  );
});
