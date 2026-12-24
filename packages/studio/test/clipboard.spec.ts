import { expect, test } from "@playwright/test";
import { parse } from "@aldente-example/poster";
import {
  button,
  exported,
  group,
  header,
  openGraph,
  publish,
  title,
} from "./support/graph.js";

test.beforeEach(openGraph);

test("Alt-drag copies selected nodes, internal cables and incoming fan-out together", async ({
  page: p,
}) => {
  const text = header(p, "Text layer"),
    print = header(p, "Print preview");
  await text.click();
  await print.click({ modifiers: ["Shift"] });
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
  const origin = await text.boundingBox();
  if (!origin) throw Error("Missing header");
  await p.keyboard.down("Alt");
  await p.mouse.move(origin.x + 50, origin.y + 15);
  await p.mouse.down();
  await p.mouse.move(origin.x + 158, origin.y + 110, { steps: 10 });
  await expect(p.locator(".aldente-copy-preview")).toHaveCount(2);
  await p.mouse.up();
  await p.keyboard.up("Alt");
  await expect(p.locator(".aldente-card")).toHaveCount(6);
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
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
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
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
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
  await expect(p.locator(".react-flow__edge")).toHaveCount(4);
  await expect(title(p).last()).toHaveValue("North\nAtlantic");
  const { root } = parse(JSON.parse((await exported(p)).toString()));
  const sink = root.nodes.find((n) => n.type === "print" && n.id !== "poster");
  const source = root.nodes.find((n) => n.type === "text" && n.id !== "type");
  expect(
    root.cables.filter((c) => c.to.node === sink?.id).map((c) => c.from.node),
  ).toEqual([source?.id]);
  await p.keyboard.press("Control+z");
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await expect(title(p)).toHaveValue("Changed after copying");
  await p.getByRole("tab").first().click();
  await p.keyboard.press("Control+v");
  await expect(p.locator(".react-flow__edge")).toHaveCount(6);
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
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
  await expect(p.locator(".aldente-card")).toHaveCount(1);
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
  await expect(p.locator(".aldente-card")).toHaveCount(0);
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
  await p
    .locator(".aldente-backdrop .aldente-header")
    .click({ button: "right" });
  await button(p, "Copy").click();
  await button(p, "New workflow").click();
  await p.mouse.click(550, 380, { button: "right" });
  await button(p, "Paste here").click();
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
  const frame = await p
    .locator(".aldente-backdrop .aldente-card")
    .boundingBox();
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
  const b = await p.locator(".aldente-card").boundingBox();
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
  await expect(p.locator(".aldente-card")).toHaveCount(2);
  await expect(p.locator(".react-flow__edge")).toHaveCount(0);
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(0);
  await button(p, "New workflow").click();
  await p.keyboard.press("Control+v");
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
  await expect(p.locator(".react-flow__edge")).toHaveCount(1);
  await p.keyboard.press("Control+z");
  await expect(p.locator(".aldente-card")).toHaveCount(0);
  await p.getByRole("tab").first().click();
  await expect(p.locator(".aldente-card")).toHaveCount(2);
  await p.keyboard.press("Control+z");
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
  await p.getByTitle("Redo").click();
  await expect(p.locator(".aldente-card")).toHaveCount(2);
  await p.keyboard.press("Control+v");
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
});

test("context menu Cut takes a frame and its members together", async ({
  page: p,
}) => {
  await header(p, "Palette").click();
  await p.getByTitle("Frame selection").click();
  await button(p, "Fit graph").click();
  await p
    .locator(".aldente-backdrop .aldente-header")
    .click({ button: "right" });
  await button(p, "Cut").click();
  await expect(p.locator(".aldente-backdrop")).toHaveCount(0);
  await expect(header(p, "Palette")).toHaveCount(0);
  await expect(p.locator(".react-flow__edge")).toHaveCount(2);
  await p.keyboard.press("Control+v");
  await expect(header(p, "Palette")).toHaveCount(1);
  await expect(p.locator(".aldente-backdrop")).toHaveCount(1);
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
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
  await expect(p.locator(".aldente-card")).toHaveCount(2);
  await p.keyboard.press("Escape");
  await header(p, "Palette").click();
  await header(p, "Wave field").click({ modifiers: ["Shift"] });
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
  await p.keyboard.press("Control+x");
  await expect(p.getByRole("alert")).toContainText("at least one node");
  await expect(p.locator(".aldente-card")).toHaveCount(2);
  await expect(p.getByTitle("Studio clipboard")).toHaveText("1 copied");
  await button(p, "New workflow").click();
  await p.keyboard.press("Control+v");
  await expect(header(p, "Text layer")).toHaveCount(1);
});

test("Select all respects text editing and the current composition", async ({
  page: p,
}) => {
  const chosen = p.locator(".aldente-card.chosen");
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
  await expect(p.locator(".aldente-card:visible")).toHaveCount(3);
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
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(6);
  await p.keyboard.press("Control+c");
  await expect(p.getByTitle("Studio clipboard")).toHaveText("6 copied");
  await button(p, "New workflow").click();
  await p.keyboard.press("Control+a");
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(0);
  await p.keyboard.press("Control+v");
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(6);
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
});
