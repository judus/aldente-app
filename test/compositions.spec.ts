import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { parse } from "@werft/poster-engine";

const header = (p: Page, name: string) =>
  p.locator(".wg-header").filter({ hasText: name });
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const title = (p: Page) => p.getByLabel("Title", { exact: true });
async function group(p: Page, name: string) {
  await p.getByTitle("Create composition").click();
  await p.getByLabel("Composition name").fill(name);
  await button(p, "Create").click();
}
async function publish(p: Page, name: string, version: number) {
  await header(p, name).click({ button: "right" });
  await p.locator(".pop").getByText("Save to composition library").click();
  const dialog = p.getByRole("dialog");
  if (version === 1) {
    await dialog.getByLabel("Category").fill("Design");
    await dialog.getByLabel("Description").fill("Poster tools");
  }
  await dialog.getByText("Publish v" + version).click();
  await expect(p.locator(".release").filter({ hasText: name })).toContainText(
    "Poster tools",
  );
}
async function exported(p: Page) {
  await p.getByLabel("Workflow", { exact: true }).click();
  const download = p.waitForEvent("download");
  await p.getByText("Export JSON").click();
  return readFile(await (await download).path());
}
test.beforeEach(async ({ page: p }) => {
  p.on("pageerror", (e) => {
    throw e;
  });
  await p.goto("/");
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
});

test("publish, pin across tabs, update one instance, roll back and detach with overrides", async ({
  page: p,
}) => {
  await header(p, "Text layer").click();
  await group(p, "Typography");
  await button(p, "Edit composition").click();
  await header(p, "Text layer").dblclick();
  await p.locator(".public").filter({ hasText: "Title" }).click();
  await p.locator("nav").getByText("North Atlantic").click();
  await p.getByLabel("Close inspector").click();
  await publish(p, "Typography", 1);
  await button(p, "New workflow").click();
  await button(p, "Add linked").click();
  await button(p, "Add linked").click();
  await p.getByLabel("Close panel").click();
  await expect(p.locator(".linked")).toHaveCount(2);
  await title(p).last().fill("Custom");
  await p.getByRole("tab").filter({ hasText: "North Atlantic" }).click();
  await button(p, "Edit composition").click();
  await title(p).fill("New default");
  await p.locator("nav").getByText("North Atlantic").click();
  await publish(p, "Typography", 2);
  await p.getByLabel("Close panel").click();
  await p.getByRole("tab").last().click();
  await expect(p.locator("footer")).toContainText("stored locally");
  await p.reload();
  const links = p.locator(".linked");
  await expect(links).toHaveText([/v1.*v2 available/, /v1.*v2 available/]);
  await expect(title(p).first()).toHaveValue("North\nAtlantic");
  await links.last().click();
  await button(p, "Update to v2").click();
  await expect(links).toHaveText([/v1/, /v2/]);
  await expect(title(p).last()).toHaveValue("Custom");
  await p.getByLabel("Composition version").selectOption({ index: 1 });
  await button(p, "Use v1").click();
  await expect(links.last()).toContainText("v1");
  await button(p, "Make local").click();
  await expect(links).toHaveCount(1);
  await expect(title(p).last()).toHaveValue("Custom");
  await p.getByTitle("Undo").click();
  await expect(links).toHaveCount(2);
  await p.getByTitle("Redo").click();
  await p.getByLabel("Close inspector").click();
  await button(p, "Edit composition").click();
  await expect(title(p)).toHaveValue("North\nAtlantic");
  await title(p).fill("Local only");
  await p.locator("nav").getByRole("button").first().click();
  await expect(title(p).first()).toHaveValue("North\nAtlantic");
});

test("nested snapshots run without the publishing library and detach recursively", async ({
  page: p,
  browser,
}) => {
  await header(p, "Palette").click();
  await header(p, "Wave field").click({ modifiers: ["Shift"] });
  await group(p, "Background");
  await header(p, "Print preview").click({ modifiers: ["Shift"] });
  await header(p, "Text layer").click({ modifiers: ["Shift"] });
  await group(p, "Poster");
  await expect(p.locator(".wg-header")).toHaveCount(1);
  await publish(p, "Poster", 1);
  await button(p, "New workflow").click();
  await button(p, "Add linked").click();
  await p.getByLabel("Close panel").click();
  const buffer = await exported(p);
  const fresh = await browser.newPage();
  try {
    await fresh.goto("/");
    await fresh.locator("[type=file]").setInputFiles({
      name: "Poster.json",
      mimeType: "application/json",
      buffer,
    });
    await expect(fresh.locator(".linked")).toContainText("v1");
    await button(fresh, "Run").click();
    await expect(fresh.locator(".artifact .poster circle")).toHaveCount(1);
    await fresh.locator(".linked").click();
    await expect(fresh.locator(".release")).toContainText("bundled");
    await button(fresh, "Make local").click();
    await fresh.getByLabel("Close inspector").click();
    await fresh.getByLabel("Close panel").click();
    const doc = parse(JSON.parse((await exported(fresh)).toString()));
    expect(doc.definitions.map((d) => d.name).sort()).toEqual([
      "Background",
      "Poster",
    ]);
    expect(doc.definitions.every((d) => !d.publication)).toBe(true);
    await header(fresh, "Poster").dblclick();
    await header(fresh, "Background").dblclick();
    await expect(fresh.locator(".wg-header")).toHaveCount(2);
  } finally {
    await fresh.close();
  }
});

test("cable search offers shared nodes and an incompatible version cannot break a wire", async ({
  page: p,
}) => {
  await header(p, "Text layer").click();
  await group(p, "Typography");
  await publish(p, "Typography", 1);
  await p.getByLabel("Close panel").click();
  const input = p.locator('.in [aria-label="Text layer"]');
  const box = await input.boundingBox();
  if (!box) throw Error("Missing text input");
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.mouse.move(540, 220, { steps: 8 });
  await p.mouse.up();
  await p
    .locator(".pop .entry")
    .filter({ hasText: "Typography · v1" })
    .locator("button")
    .click();
  await expect(p.locator(".linked")).toHaveCount(1);
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
  await button(p, "Edit composition").click();
  await header(p, "Text layer").dblclick();
  await p.locator(".public").filter({ hasText: "outputs" }).click();
  await p.locator("nav").getByText("North Atlantic").click();
  await p.getByLabel("Close inspector").click();
  await p
    .locator(".wg-card")
    .filter({ hasText: "Edit composition" })
    .locator(".wg-header")
    .click({ button: "right" });
  await p.locator(".pop").getByText("Save to composition library").click();
  await button(p, "Publish v2").click();
  await p.getByLabel("Close panel").click();
  await p.locator(".linked").click();
  await button(p, "Update to v2").click();
  await expect(p.getByRole("alert")).toContainText("Missing outputs port");
  await expect(p.locator(".linked")).toContainText("v1");
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
  await expect(p.locator(".poster")).toContainText("Atlantic");
  await button(p, "Composition library").click();
  await p
    .getByRole("article")
    .getByLabel("Composition version")
    .selectOption({ index: 1 });
  await button(p, "Add linked").click();
  await expect(p.locator(".linked")).toHaveText([/v1/, /v1/]);
});

test("expanding a shared parent separates its nested links from other instances", async ({
  page: p,
}) => {
  await header(p, "Text layer").click();
  await group(p, "Typography");
  await publish(p, "Typography", 1);
  await button(p, "New workflow").click();
  await button(p, "Add linked").click();
  await p.getByLabel("Close panel").click();
  await group(p, "Caption");
  await publish(p, "Caption", 1);
  await button(p, "New workflow").click();
  const add = async (name: string) =>
    p
      .locator(".release")
      .filter({ hasText: name })
      .getByText("Add linked")
      .click();
  await add("Typography");
  await add("Caption");
  await p.getByLabel("Close panel").click();
  await header(p, "Caption").click({ button: "right" });
  await p.getByText("Expand instance").click();
  await expect(header(p, "Typography")).toHaveCount(2);
  await expect(p.locator(".linked")).toHaveCount(1);
  const doc = parse(JSON.parse((await exported(p)).toString()));
  expect(doc.definitions).toHaveLength(2);
  expect(doc.definitions.filter((d) => d.publication)).toHaveLength(1);
});

test("frames follow members through extraction and expansion", async ({
  page: p,
}) => {
  await header(p, "Palette").click();
  await p.getByTitle("Frame selection").click();
  await header(p, "Palette").click();
  await group(p, "Theme");
  await expect(p.locator(".wg-backdrop")).toHaveCount(0);
  await header(p, "Theme").click({ button: "right" });
  await button(p, "Expand instance").click();
  await expect(p.locator(".wg-backdrop")).toHaveCount(1);
  await button(p, "Fit graph").click();
  await p.locator(".wg-backdrop .wg-header").click();
  await button(p, "Duplicate").click();
  await expect(p.locator(".wg-backdrop")).toHaveCount(2);
  await expect(header(p, "Palette")).toHaveCount(2);
});

test("Alt-drag copies selected nodes, internal cables and incoming fan-out together", async ({
  page: p,
}) => {
  const text = header(p, "Text layer"),
    print = header(p, "Print preview");
  await text.click();
  await print.click({ modifiers: ["Shift"] });
  await expect(p.locator(".wg-card.chosen")).toHaveCount(2);
  const origin = await text.boundingBox();
  if (!origin) throw Error("Missing header");
  await p.keyboard.down("Alt");
  await p.mouse.move(origin.x + 50, origin.y + 15);
  await p.mouse.down();
  await p.mouse.move(origin.x + 158, origin.y + 110, { steps: 10 });
  await expect(p.locator(".wg-copy-preview")).toHaveCount(2);
  await p.mouse.up();
  await p.keyboard.up("Alt");
  await expect(p.locator(".wg-card")).toHaveCount(6);
  await expect(p.locator(".wg-card.chosen")).toHaveCount(2);
  await expect(p.locator(".react-flow__edge")).toHaveCount(6);
  const { root } = parse(JSON.parse((await exported(p)).toString()));
  const source = root.nodes.find((n) => n.type === "text" && n.id !== "type");
  const sink = root.nodes.find((n) => n.type === "print" && n.id !== "poster");
  if (!source || !sink) throw Error("Expected two copies");
  expect(sink.position.x - source.position.x).toBeCloseTo(735);
  expect(sink.position.y - source.position.y).toBeCloseTo(-26);
  for (const [id, input] of [
    ["poster", "type"],
    [sink.id, source.id],
  ]) {
    const incoming = root.cables.filter((c) => c.to.node === id);
    expect(
      Object.fromEntries(incoming.map((c) => [c.to.port, c.from.node])),
    ).toEqual({ text: input, waves: "wave", palette: "colors" });
  }
  await p.getByTitle("Undo").click();
  await expect(p.locator(".wg-card")).toHaveCount(4);
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
  await expect(p.locator(".wg-card.chosen")).toHaveCount(2);
});

test("copy is a snapshot and only reconnects external inputs in the original scene", async ({
  page: p,
}) => {
  await header(p, "Text layer").click();
  await header(p, "Print preview").click({ modifiers: ["Shift"] });
  await p.keyboard.press("Control+c");
  await expect(p.getByTitle("Studio clipboard")).toContainText("2 copied");
  await expect(p.getByTitle("Undo")).toBeDisabled();
  await title(p).fill("Changed after copying");
  await p.keyboard.press("Control+Shift+s");
  await p.getByLabel("Workflow name").fill("Same IDs");
  await button(p, "Save copy").click();
  await p.keyboard.press("Control+v");
  await expect(p.locator(".wg-card.chosen")).toHaveCount(2);
  await expect(p.locator(".react-flow__edge")).toHaveCount(4);
  await expect(title(p).last()).toHaveValue("North\nAtlantic");
  const { root } = parse(JSON.parse((await exported(p)).toString()));
  const sink = root.nodes.find((n) => n.type === "print" && n.id !== "poster");
  const source = root.nodes.find((n) => n.type === "text" && n.id !== "type");
  expect(
    root.cables.filter((c) => c.to.node === sink?.id).map((c) => c.from.node),
  ).toEqual([source?.id]);
  await p.keyboard.press("Control+z");
  await expect(p.locator(".wg-card")).toHaveCount(4);
  await expect(title(p)).toHaveValue("Changed after copying");
  await p.getByRole("tab").first().click();
  await p.keyboard.press("Control+v");
  await expect(p.locator(".react-flow__edge")).toHaveCount(6);
  await expect(p.locator(".wg-card.chosen")).toHaveCount(2);
});

test("paste installs nested compositions once and rejects a recursive paste atomically", async ({
  page: p,
}) => {
  await header(p, "Palette").click();
  await group(p, "Inner");
  await group(p, "Outer");
  await expect(header(p, "Outer")).toBeVisible();
  await p.keyboard.press("Control+c");
  await expect(p.getByTitle("Studio clipboard")).toHaveText("1 copied");
  await button(p, "Edit composition").click();
  await p.keyboard.press("Control+v");
  await expect(p.getByRole("alert")).toContainText("Recursive composition");
  await expect(p.locator(".wg-card")).toHaveCount(1);
  await p.keyboard.press("Escape");
  await button(p, "New workflow").click();
  await p.keyboard.press("Control+v");
  await expect(header(p, "Outer")).toHaveCount(1);
  await p.keyboard.press("Control+v");
  await expect(header(p, "Outer")).toHaveCount(2);
  const doc = parse(JSON.parse((await exported(p)).toString()));
  expect(doc.definitions.map((d) => d.name).sort()).toEqual(["Inner", "Outer"]);
  expect(doc.root.nodes[0]?.type).toEqual(doc.root.nodes[1]?.type);
  expect(doc.root.nodes[0]?.position).not.toEqual(doc.root.nodes[1]?.position);
  await p.getByTitle("Undo").click();
  await p.getByTitle("Undo").click();
  await expect(p.locator(".wg-card")).toHaveCount(0);
  await p.getByTitle("Redo").click();
  await expect(header(p, "Outer")).toHaveCount(1);
  await expect(p.locator("footer")).toContainText("Draft stored locally");
  await p.reload();
  await expect(p.getByTitle("Studio clipboard")).toHaveCount(0);
  await expect(header(p, "Outer")).toHaveCount(1);
});

test("context menu copies a frame with its members and pastes at the pointer", async ({
  page: p,
}) => {
  await header(p, "Palette").click();
  await p.getByTitle("Frame selection").click();
  await button(p, "Fit graph").click();
  await p.locator(".wg-backdrop .wg-header").click({ button: "right" });
  await button(p, "Copy").click();
  await button(p, "New workflow").click();
  await p.mouse.click(550, 380, { button: "right" });
  await button(p, "Paste here").click();
  await expect(p.locator(".wg-card.chosen")).toHaveCount(2);
  const frame = await p.locator(".wg-backdrop .wg-card").boundingBox();
  if (!frame) throw Error("Missing frame");
  expect(frame.x + frame.width / 2).toBeCloseTo(550, 0);
  expect(frame.y + frame.height / 2).toBeCloseTo(380, 0);
  const { root } = parse(JSON.parse((await exported(p)).toString()));
  expect(root.annotations?.[0]).toMatchObject({
    kind: "frame",
    members: [root.nodes[0]?.id],
  });
  expect(root.nodes[0]?.id).not.toBe("colors");
});

test("text editing leaves graph shortcuts alone and a pinned version travels across tabs", async ({
  page: p,
}) => {
  await header(p, "Palette").click();
  await group(p, "Swatches");
  await publish(p, "Swatches", 1);
  await button(p, "Add linked").click();
  await p.getByLabel("Close panel").click();
  await p.keyboard.press("Control+c");
  await expect(p.getByTitle("Studio clipboard")).toContainText("1 copied");
  await header(p, "Text layer").click();
  await title(p).focus();
  for (const key of ["x", "c", "v"]) {
    const handledByBrowser = await title(p).evaluate(
      (el, key) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", {
            key,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
          }),
        ),
      key,
    );
    expect(handledByBrowser).toBe(true);
  }
  await button(p, "New workflow").click();
  await p.mouse.move(610, 415);
  await p.keyboard.press("Control+v");
  await expect(p.locator(".linked")).toHaveText(/v1/);
  const b = await p.locator(".wg-card").boundingBox();
  if (!b) throw Error("Missing copy");
  expect(b.x + b.width / 2).toBeCloseTo(610, 0);
  expect(b.y + b.height / 2).toBeCloseTo(415, 0);
  const doc = parse(JSON.parse((await exported(p)).toString()));
  expect(doc.definitions).toHaveLength(1);
  expect(doc.definitions[0]?.publication?.version).toBe(1);
});

test("Ctrl+X moves a wired selection across workflows with independent undo", async ({
  page: p,
}) => {
  await header(p, "Text layer").click();
  await header(p, "Print preview").click({ modifiers: ["Shift"] });
  await p.keyboard.press("Control+x");
  await expect(p.getByTitle("Studio clipboard")).toHaveText("2 cut");
  await expect(p.locator(".wg-card")).toHaveCount(2);
  await expect(p.locator(".react-flow__edge")).toHaveCount(0);
  await expect(p.locator(".wg-card.chosen")).toHaveCount(0);
  await button(p, "New workflow").click();
  await p.keyboard.press("Control+v");
  await expect(p.locator(".wg-card.chosen")).toHaveCount(2);
  await expect(p.locator(".react-flow__edge")).toHaveCount(1);
  await p.keyboard.press("Control+z");
  await expect(p.locator(".wg-card")).toHaveCount(0);
  await p.getByRole("tab").first().click();
  await expect(p.locator(".wg-card")).toHaveCount(2);
  await p.keyboard.press("Control+z");
  await expect(p.locator(".wg-card")).toHaveCount(4);
  await expect(p.locator(".wg-card.chosen")).toHaveCount(2);
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
  await p.getByTitle("Redo").click();
  await expect(p.locator(".wg-card")).toHaveCount(2);
  await p.keyboard.press("Control+v");
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
});

test("context menu Cut takes a frame and its members together", async ({
  page: p,
}) => {
  await header(p, "Palette").click();
  await p.getByTitle("Frame selection").click();
  await button(p, "Fit graph").click();
  await p.locator(".wg-backdrop .wg-header").click({ button: "right" });
  await button(p, "Cut").click();
  await expect(p.locator(".wg-backdrop")).toHaveCount(0);
  await expect(header(p, "Palette")).toHaveCount(0);
  await expect(p.locator(".react-flow__edge")).toHaveCount(2);
  await p.keyboard.press("Control+v");
  await expect(header(p, "Palette")).toHaveCount(1);
  await expect(p.locator(".wg-backdrop")).toHaveCount(1);
  await expect(p.locator(".wg-card.chosen")).toHaveCount(2);
  await expect(p.locator(".react-flow__edge")).toHaveCount(2);
});

test("a rejected cut preserves the graph and previous clipboard", async ({
  page: p,
}) => {
  await header(p, "Text layer").click();
  await p.keyboard.press("Control+c");
  await header(p, "Palette").click();
  await header(p, "Wave field").click({ modifiers: ["Shift"] });
  await group(p, "Background");
  await button(p, "Edit composition").click();
  await header(p, "Palette").click();
  await p.keyboard.press("Control+x");
  await expect(p.getByRole("alert")).toContainText("composition interface");
  await expect(p.locator(".wg-card")).toHaveCount(2);
  await p.keyboard.press("Escape");
  await header(p, "Palette").click();
  await header(p, "Wave field").click({ modifiers: ["Shift"] });
  await expect(p.locator(".wg-card.chosen")).toHaveCount(2);
  await p.keyboard.press("Control+x");
  await expect(p.getByRole("alert")).toContainText("at least one node");
  await expect(p.locator(".wg-card")).toHaveCount(2);
  await expect(p.getByTitle("Studio clipboard")).toHaveText("1 copied");
  await button(p, "New workflow").click();
  await p.keyboard.press("Control+v");
  await expect(header(p, "Text layer")).toHaveCount(1);
});

test("Select all respects text editing and the current composition", async ({
  page: p,
}) => {
  const chosen = p.locator(".wg-card.chosen");
  await header(p, "Palette").click();
  await title(p).focus();
  await p.keyboard.press("Control+a");
  expect(
    await title(p).evaluate((el: HTMLTextAreaElement) =>
      el.value.slice(el.selectionStart, el.selectionEnd),
    ),
  ).toBe("North\nAtlantic");
  await expect(chosen).toHaveCount(1);
  await header(p, "Palette").click();
  await p.keyboard.press("Control+a");
  await expect(chosen).toHaveCount(4);
  await expect(p.getByTitle("Undo")).toBeDisabled();
  await header(p, "Wave field").click({ modifiers: ["Shift"] });
  await expect(chosen).toHaveCount(3);
  await group(p, "Trio");
  await button(p, "Edit composition").click();
  await expect(p.locator(".wg-card:visible")).toHaveCount(3);
  await p.keyboard.press("Control+a");
  await expect(chosen).toHaveCount(3);
  await p.keyboard.press("Control+c");
  await expect(p.getByTitle("Studio clipboard")).toHaveText("3 copied");
});

test("Select all includes frames, notes and offscreen nodes without duplicating members", async ({
  page: p,
}) => {
  await header(p, "Palette").click();
  await p.getByTitle("Frame selection").click();
  await p.getByTitle("Add note").click();
  await p.getByTitle("Zoom in").click();
  await p.getByTitle("Zoom in").click();
  await p.keyboard.press("Control+a");
  await expect(p.locator(".wg-card.chosen")).toHaveCount(6);
  await p.keyboard.press("Control+c");
  await expect(p.getByTitle("Studio clipboard")).toHaveText("6 copied");
  await button(p, "New workflow").click();
  await p.keyboard.press("Control+a");
  await expect(p.locator(".wg-card.chosen")).toHaveCount(0);
  await p.keyboard.press("Control+v");
  await expect(p.locator(".wg-card.chosen")).toHaveCount(6);
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
});
