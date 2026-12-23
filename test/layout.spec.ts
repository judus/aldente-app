import { test, expect, type Locator, type Page } from "@playwright/test";

async function box(node: Locator) {
  const b = await node.boundingBox();
  if (!b) throw Error("Missing shape");
  return b;
}
const card = (p: Page, id: string) =>
  p.locator('.react-flow__node[data-id="' + id + '"] .wg-card');
async function drag(
  p: Page,
  grip: Locator,
  dx: number,
  dy: number,
  preview?: () => Promise<void>,
) {
  const b = await box(grip);
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + dx, y + dy, { steps: 8 });
  await preview?.();
  await p.mouse.up();
}
test.beforeEach(async ({ page: p }) => {
  p.on("pageerror", (e) => {
    throw e;
  });
  await p.goto("/");
  await expect(p.locator(".wg-card")).toHaveCount(4);
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
});
test("right inspector remains open independently of the left panel", async ({
  page: p,
}) => {
  await card(p, "type").locator(".wg-header").dblclick();
  const inspector = p.getByRole("complementary", { name: "Node properties" });
  await expect(inspector).toContainText("Text layer");
  await p.getByTitle("Node library", { exact: true }).click();
  await expect(p.getByLabel("Search nodes")).toBeVisible();
  expect((await box(inspector)).x).toBeGreaterThan(
    (await box(p.locator(".canvas"))).x,
  );
  await p.getByLabel("Close panel").click();
  await expect(inspector).toBeVisible();
  await p.getByTitle("Node library", { exact: true }).click();
  await p.getByLabel("Close inspector").click();
  await expect(p.getByLabel("Search nodes")).toBeVisible();
  await expect(inspector).toBeHidden();
});
test("resize expands text, undo and redo once, persist and reset", async ({
  page: p,
}) => {
  const c = card(p, "type");
  await c.locator(".wg-header").click();
  const old = await box(c),
    field = await box(c.locator("textarea"));
  await drag(p, c.locator(".corner"), 42, 80);
  expect((await box(c)).width).toBeCloseTo(old.width + 42, 0);
  expect((await box(c.locator("textarea"))).height).toBeGreaterThan(
    field.height + 60,
  );
  await p.getByTitle("Undo").click();
  expect((await box(c)).width).toBe(old.width);
  await p.getByTitle("Redo").click();
  await expect(p.locator("footer")).toContainText("Draft stored locally");
  await p.reload();
  await c.locator(".wg-header").click();
  await expect(c).toHaveCSS("width", "362px");
  await c.locator(".corner").dblclick();
  await expect(c).toHaveCSS("width", "320px");
  await drag(p, c.locator(".left"), 34, 0);
  await expect(c).toHaveCSS("width", "286px");
});
test("independent grid visibility, snapping, Alt bypass and preferences", async ({
  page: p,
}) => {
  await p.getByTitle("Grid and guides").click();
  await p.getByLabel("Show grid").uncheck();
  await p.getByLabel("Grid spacing").selectOption("24");
  await p.keyboard.press("Escape");
  await p.getByTitle("Snap to grid").click();
  await expect(p.locator(".react-flow__background")).toHaveCount(0);
  const c = card(p, "type"),
    header = c.locator(".wg-header");
  const b = await box(c);
  await drag(p, header, 30, 40);
  expect((await box(c)).x - b.x).toBeCloseTo(24, 0);
  expect((await box(c)).y - b.y).toBeCloseTo(40, 0);
  await drag(p, c.locator(".right"), 28, 0);
  await expect(c).toHaveCSS("width", "360px");
  await p.keyboard.down("Alt");
  await drag(p, header, -13, 7);
  await p.keyboard.up("Alt");
  const free = (await box(c)).x - b.x;
  expect(free).toBeGreaterThan(8);
  expect(free).toBeLessThan(16);
  await p.reload();
  await expect(p.getByTitle("Snap to grid")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(p.locator(".react-flow__background")).toHaveCount(0);
});
test("socket guides align while dragging and clear on release", async ({
  page: p,
}) => {
  const text = card(p, "type"),
    poster = card(p, "poster");
  const output = text.locator(".react-flow__handle"),
    input = poster.locator('[aria-label="Text layer"]');
  const dy = (await box(input)).y - (await box(output)).y;
  await drag(p, text.locator(".wg-header"), 12, dy + 3, async () => {
    await expect(p.locator(".wg-guide.socket")).toBeVisible();
  });
  await expect(p.locator(".wg-guide")).toHaveCount(0);
  expect((await box(output)).y).toBeCloseTo((await box(input)).y, 0);
});
test("align and distribute a selection with different node sizes", async ({
  page: p,
}) => {
  const cards = ["type", "colors", "poster"].map((id) => card(p, id));
  for (const c of cards)
    await c.locator(".wg-header").click({ modifiers: ["Shift"] });
  const arrange = p.getByTitle("Arrange selection");
  await arrange.click();
  await p.getByRole("button", { name: "Align top", exact: true }).click();
  const aligned = await Promise.all(cards.map(box));
  expect(new Set(aligned.map((b) => b.y)).size).toBe(1);
  await p.getByTitle("Undo").click();
  await arrange.click();
  await p.getByRole("button", { name: "Distribute horizontally" }).click();
  const [a, b, c] = await Promise.all(cards.map(box));
  if (!a || !b || !c) throw Error("Missing selection");
  expect(b.x - a.x - a.width).toBeCloseTo(c.x - b.x - b.width, 0);
});
test("cable styles and editable waypoints survive reload", async ({
  page: p,
}) => {
  const style = p.getByTitle("Cable style");
  for (const name of ["Rounded orthogonal", "Orthogonal", "Straight"]) {
    await style.click();
    await p.getByRole("button", { name, exact: true }).click();
  }
  const path = p.locator(".react-flow__edge-path").nth(1);
  const at = await path.evaluate((e) => {
    const line = e as SVGPathElement;
    const pt = line
      .getPointAtLength(line.getTotalLength() / 2)
      .matrixTransform(line.getScreenCTM());
    return { x: pt.x, y: pt.y };
  });
  await p.mouse.dblclick(at.x, at.y);
  const waypoint = p.locator(".wg-waypoint");
  await expect(waypoint).toHaveCount(1);
  const old = await box(waypoint);
  await drag(p, waypoint, 36, 16);
  expect((await box(waypoint)).x - old.x).toBeCloseTo(36, 0);
  await p.getByTitle("Undo").click();
  expect((await box(waypoint)).x).toBeCloseTo(old.x, 0);
  await expect(p.locator("footer")).toContainText("Draft stored locally");
  await p.reload();
  await expect(waypoint).toBeVisible();
  await style.click();
  await expect(
    p.getByRole("button", { name: "Straight", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await p.keyboard.press("Escape");
  await waypoint.dblclick();
  await expect(waypoint).toHaveCount(0);
});

test("collapse retains sockets, resized geometry and history", async ({
  page: p,
}) => {
  const c = card(p, "type");
  await c.locator(".wg-header").click();
  await drag(p, c.locator(".corner"), 30, 80);
  const grown = await box(c);
  await c.getByRole("button", { name: "Collapse Text layer" }).click();
  await expect(c.locator(".wg-body")).toBeHidden();
  await expect(c.locator(".react-flow__handle")).toBeVisible();
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
  expect((await box(c)).height).toBeLessThan(90);
  await p.getByTitle("Undo").click();
  expect((await box(c)).height).toBeCloseTo(grown.height, 0);
  await p.getByTitle("Redo").click();
  await expect(p.locator("footer")).toContainText("Draft stored locally");
  await p.reload();
  await c.getByRole("button", { name: "Expand Text layer" }).click();
  expect((await box(c)).height).toBeCloseTo(grown.height, 0);
});
