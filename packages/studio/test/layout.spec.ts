import { test, expect, type Locator, type Page } from "@playwright/test";

async function box(node: Locator) {
  const b = await node.boundingBox();
  if (!b) throw Error("Missing shape");
  return b;
}
const card = (p: Page, id: string) =>
  p.locator('.react-flow__node[data-id="' + id + '"] .aldente-card');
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
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
});
test("switching sidebar tools keeps the panel and canvas edges fixed", async ({
  page: p,
}) => {
  const panel = p.locator(".panel:not(.inspector)");
  const tools = p.locator(".rail button[aria-pressed]");
  for (const width of [1440, 360]) {
    await p.setViewportSize({ width, height: 780 });
    const rail = await box(p.locator(".rail"));
    const expected = Math.min(320, width - rail.width);
    let canvas: number | undefined;
    for (const tool of await tools.all()) {
      await tool.click();
      const bounds = await box(panel);
      expect(bounds.x).toBe(rail.width);
      expect(bounds.width).toBe(expected);
      const x = (await box(p.locator(".canvas"))).x;
      canvas ??= x;
      expect(x).toBe(canvas);
    }
  }
});
test("the node library scrolls under the wheel and keeps search in reach", async ({
  page: p,
}) => {
  await p.getByTitle("Node library", { exact: true }).click();
  const search = p.getByLabel("Search nodes");
  const rows = p.locator(".panel .entry");
  const first = rows.first();
  await first.hover();
  await p.mouse.wheel(0, 500);
  await expect(first).not.toBeInViewport();
  await expect(search).toBeInViewport();
  await p.mouse.wheel(0, -500);
  await expect(first).toBeInViewport();
  await p.mouse.wheel(0, 10000);
  await expect(rows.last()).toBeInViewport();
  await search.fill("e");
  await expect(first).toBeInViewport();
});
test("right inspector remains open independently of the left panel", async ({
  page: p,
}) => {
  await card(p, "type").locator(".aldente-header").dblclick();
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
  await c.locator(".aldente-header").click();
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
  await c.locator(".aldente-header").click();
  await expect(c).toHaveCSS("width", "362px");
  await c.locator(".corner").dblclick();
  await expect(c).toHaveCSS("width", "320px");
  await drag(p, c.locator(".left"), 34, 0);
  await expect(c).toHaveCSS("width", "286px");
});
test("global snapping persists across tabs and allows free motion when off", async ({
  page: p,
}) => {
  await p.getByTitle("Grid and guides").click();
  await p.getByLabel("Show grid").uncheck();
  await p.getByLabel("Grid spacing").selectOption("24");
  await p.keyboard.press("Escape");
  await p.getByTitle("Snap to grid").click();
  await expect(p.locator(".react-flow__background")).toHaveCount(0);
  const c = card(p, "type"),
    header = c.locator(".aldente-header");
  const b = await box(c);
  await drag(p, header, 30, 40);
  expect((await box(c)).x - b.x).toBeCloseTo(24, 0);
  expect((await box(c)).y - b.y).toBeCloseTo(40, 0);
  await drag(p, c.locator(".right"), 28, 0);
  await expect(c).toHaveCSS("width", "360px");
  await drag(p, header, -19, 7);
  expect((await box(c)).x - b.x).toBeCloseTo(0, 0);
  await p.getByTitle("Snap to grid").click();
  await drag(p, header, 11, 7);
  const free = (await box(c)).x - b.x;
  expect(free).toBeGreaterThan(8);
  expect(free).toBeLessThan(16);
  await p.getByTitle("Snap to grid").click();
  await p.getByTitle("New workflow").click();
  await expect(p.getByTitle("Snap to grid")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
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
  await p.getByTitle("Grid and guides").click();
  await p.getByLabel("Snap target").selectOption("guides");
  await p.keyboard.press("Escape");
  await p.getByTitle("Snap to guides").click();
  const text = card(p, "type"),
    poster = card(p, "poster");
  const output = text.locator(".react-flow__handle"),
    input = poster.locator('[aria-label="Text layer"]');
  const dy = (await box(input)).y - (await box(output)).y;
  await drag(p, text.locator(".aldente-header"), 12, dy + 3, async () => {
    await expect(p.locator(".aldente-guide.socket")).toBeVisible();
  });
  await expect(p.locator(".aldente-guide")).toHaveCount(0);
  expect((await box(output)).y).toBeCloseTo((await box(input)).y, 0);
});
test("align and distribute a selection with different node sizes", async ({
  page: p,
}) => {
  const cards = ["type", "colors", "poster"].map((id) => card(p, id));
  for (const c of cards)
    await c.locator(".aldente-header").click({ modifiers: ["Shift"] });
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
  const waypoint = p.locator(".aldente-waypoint");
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
  await c.locator(".aldente-header").click();
  await drag(p, c.locator(".corner"), 30, 80);
  const grown = await box(c);
  await c.getByRole("button", { name: "Collapse Text layer" }).click();
  await expect(c.locator(".aldente-body")).toBeHidden();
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

test("density changes reflow rows and keep wires aligned on manually sized cards", async ({
  page: p,
}) => {
  const text = card(p, "type"),
    port = text.locator(".react-flow__handle"),
    field = text.locator(".aldente-field.toggle");
  const menu = p.getByTitle("Node density");
  const choose = async (name: string) => {
    await menu.click();
    await p.getByRole("button", { name, exact: true }).click();
  };
  const wireOffset = () =>
    port.evaluate((handle) => {
      const rect = handle.getBoundingClientRect();
      return Math.min(
        ...Array.from(
          document.querySelectorAll<SVGPathElement>(".react-flow__edge-path"),
          (line) => {
            const pt = line
              .getPointAtLength(0)
              .matrixTransform(line.getScreenCTM());
            return Math.hypot(
              pt.x - rect.right,
              pt.y - rect.top - rect.height / 2,
            );
          },
        ),
      );
    });
  const zoom = await p.locator(".camera > span").textContent();
  const original = await box(text);
  await expect(field).toHaveCSS("height", "26px");
  await menu.click();
  await expect(
    p.getByRole("button", { name: "Compact", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await p.getByRole("button", { name: "Comfortable", exact: true }).click();
  await expect(field).toHaveCSS("height", "32px");
  expect((await box(text)).height).toBeGreaterThan(original.height);
  await expect(p.getByTitle("Undo")).toBeDisabled();
  await text.locator(".aldente-header").click();
  await drag(p, text.locator(".corner"), 26, 34);
  const sized = await box(text),
    hit = await box(port);
  await choose("Dense");
  await expect(field).toHaveCSS("height", "22px");
  expect((await box(port)).width).toBe(hit.width);
  expect((await box(port)).y).toBeLessThan(hit.y);
  expect(await box(text)).toEqual(sized);
  await expect.poll(wireOffset).toBeLessThan(1);
  expect(await p.locator(".camera > span").textContent()).toBe(zoom);
  await p.getByTitle("Undo").click();
  expect((await box(text)).height).toBeLessThan(original.height);
  await p.reload();
  await expect(field).toHaveCSS("height", "22px");
  await choose("Compact");
  await expect(field).toHaveCSS("height", "26px");
});
test("canvas preferences without a density use Compact and retain snap and cable style", async ({
  page: p,
}) => {
  await p.evaluate(() =>
    localStorage.setItem(
      "aldente.canvas",
      JSON.stringify({
        grid: false,
        snap: true,
        spacing: 24,
        guides: true,
        cables: "straight",
      }),
    ),
  );
  await p.reload();
  await expect(card(p, "type").locator(".aldente-field.toggle")).toHaveCSS(
    "height",
    "26px",
  );
  await expect(p.getByTitle("Snap to grid")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await p.getByTitle("Cable style").click();
  await expect(
    p.getByRole("button", { name: "Straight", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("node density menu stays on screen when the toolbar wraps", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 365, height: 805 });
  await p.getByTitle("Node density").click();
  const menu = await box(p.locator(".camera .layout-options"));
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThanOrEqual(365);
  await p.getByRole("button", { name: "Dense", exact: true }).click();
  await expect(card(p, "type").locator(".aldente-field.toggle")).toHaveCSS(
    "height",
    "22px",
  );
});

test("body drag, cancellation, Shift box selection and left-drag panning", async ({
  page: p,
}) => {
  const node = card(p, "type"),
    before = await box(node);
  const start = async () => {
    await p.mouse.move(before.x + 4, before.y + before.height / 2);
    await p.mouse.down();
    await p.mouse.move(before.x + 54, before.y + before.height / 2, {
      steps: 6,
    });
  };
  await start();
  await p.keyboard.press("Escape");
  await p.mouse.up();
  await expect.poll(async () => (await box(node)).x).toBeCloseTo(before.x, 0);
  await start();
  await p.mouse.up();
  await expect
    .poll(async () => (await box(node)).x)
    .toBeGreaterThan(before.x + 30);
  await p.getByTitle("Undo").click();
  const pane = p.locator(".react-flow__pane");
  const dragCanvas = async () => {
    await p.mouse.move(before.x - 18, before.y - 18);
    await p.mouse.down();
    await p.mouse.move(before.x + 24, before.y + 30, { steps: 8 });
    await p.mouse.up();
  };
  await p.mouse.click(before.x - 18, before.y - 18);
  await expect(pane).toHaveCSS("cursor", "default");
  await p.keyboard.down("Shift");
  await expect(pane).toHaveCSS("cursor", "crosshair");
  await dragCanvas();
  await p.keyboard.up("Shift");
  await expect(node).toHaveClass(/chosen/);
  expect((await box(node)).x).toBeCloseTo(before.x, 0);
  const palette = card(p, "colors");
  await palette.locator(".aldente-header").click();
  await p.keyboard.down("Shift");
  await dragCanvas();
  await p.keyboard.up("Shift");
  await expect(node).toHaveClass(/chosen/);
  await expect(palette).toHaveClass(/chosen/);
  await expect(pane).toHaveCSS("cursor", "default");
  await p.mouse.click(before.x - 18, before.y - 18);
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(0);
  await dragCanvas();
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(0);
  await expect
    .poll(async () => (await box(node)).x)
    .toBeGreaterThan(before.x + 20);
});

test("instance title and tint survive reload as one edit", async ({
  page: p,
}) => {
  const a = card(p, "type"),
    h = a.locator(".aldente-header");
  await h.click();
  await p.getByTitle("Node appearance").click();
  await p.getByLabel("Instance title").fill("Headline");
  await p.getByTitle("Tint #245961").click();
  await p.getByRole("button", { name: "Apply" }).click();
  await expect(h).toContainText("Headline");
  await p.getByTitle("Undo").click();
  await expect(h).toContainText("Text layer");
  await p.getByTitle("Redo").click();
  await expect(h).toHaveCSS("background-color", "rgb(36, 89, 97)");
  await expect(p.locator("footer")).toContainText("Draft stored locally");
  await p.reload();
  await expect(h).toContainText("Headline");
});

test("frame motion, independent removal, notes and camera bookmarks", async ({
  page: p,
}) => {
  const a = card(p, "type"),
    b = card(p, "colors");
  await a.locator(".aldente-header").click();
  await b.locator(".aldente-header").click({ modifiers: ["Shift"] });
  await p.getByTitle("Frame selection").click();
  const frame = p.locator(".aldente-backdrop .aldente-header");
  await expect(frame).toHaveCount(1);
  await p.getByTitle("Fit graph").click();
  const before = await box(a);
  await drag(p, frame, 50, 50);
  await expect
    .poll(async () => (await box(a)).x)
    .toBeGreaterThan(before.x + 30);
  await p.getByTitle("Remove", { exact: true }).click();
  await expect(a).toBeVisible();
  await expect(frame).toHaveCount(0);
  await p.getByTitle("Add note").click();
  await p.getByLabel("Note text").fill("Remember this");
  await expect(p.locator(".sticky-text")).toHaveText("Remember this");
  await p.getByTitle("Camera bookmarks").click();
  await p.getByLabel("Bookmark name").fill("Overview");
  await p.getByText("Save view in tab").click();
  await expect(p.getByText("Overview", { exact: true })).toBeVisible();
  await expect(p.locator("footer")).toContainText("Draft stored locally");
  await p.reload();
  await expect(p.locator(".sticky-text")).toHaveText("Remember this");
});

test("auto layout previews, applies a selection and undoes in a single step", async ({
  page: p,
}) => {
  const a = card(p, "type"),
    b = card(p, "colors"),
    fixed = card(p, "poster");
  await a.locator(".aldente-header").click();
  await b.locator(".aldente-header").click({ modifiers: ["Shift"] });
  const before = await box(a),
    other = await box(fixed);
  await p.getByTitle("Auto arrange").click();
  await expect(p.getByLabel("Arrange scope")).toHaveValue("Selection");
  await p.getByText("Cancel", { exact: true }).click();
  expect(await box(a)).toEqual(before);
  await p.getByTitle("Auto arrange").click();
  await p.getByRole("button", { name: "Apply layout" }).click();
  await expect.poll(async () => (await box(a)).y).not.toEqual(before.y);
  expect(await box(fixed)).toEqual(other);
  await p.getByTitle("Undo").click();
  await expect.poll(() => box(a)).toEqual(before);
});

test("Alt-drag previews a copy, leaves originals fixed and commits a single edit", async ({
  page: p,
}) => {
  const original = card(p, "type");
  const header = original.locator(".aldente-header");
  const before = await box(original);
  const preview = p.locator(".aldente-copy-preview");
  await header.click({ modifiers: ["Alt"] });
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await p.keyboard.down("Alt");
  await drag(p, header, 100, 75, async () => {
    await expect(preview).toHaveCount(1);
    await expect(p.locator(".aldente-card")).toHaveCount(4);
    expect(await box(original)).toEqual(before);
    await p.keyboard.press("Escape");
    await expect(preview).toHaveCount(0);
  });
  await p.keyboard.up("Alt");
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await expect(p.getByTitle("Undo")).toBeDisabled();
  await p.getByTitle("Snap to grid").click();
  await p.getByTitle("Zoom out").click();
  await expect(p.locator(".camera")).toContainText("80%");
  const zoomed = await box(original);
  await p.keyboard.down("Alt");
  let target = zoomed;
  await drag(p, header, 105, 78, async () => {
    await expect(preview).toHaveCount(1);
    target = await box(preview);
    await p.keyboard.up("Alt");
  });
  await expect(preview).toHaveCount(0);
  await expect(p.locator(".aldente-card")).toHaveCount(5);
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
  expect(await box(original)).toEqual(zoomed);
  const copy = await box(p.locator(".aldente-card.chosen"));
  expect(copy.x).toBeCloseTo(target.x, 0);
  expect(copy.y).toBeCloseTo(target.y, 0);
  expect(copy.x - zoomed.x).toBeGreaterThan(70);
  expect((copy.x - zoomed.x) / 16).toBeCloseTo(
    Math.round((copy.x - zoomed.x) / 16),
    2,
  );
  await p.getByTitle("Undo").click();
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await p.getByTitle("Redo").click();
  await expect(p.locator(".aldente-card")).toHaveCount(5);
  await expect(p.locator("footer")).toContainText("Draft stored locally");
  await p.reload();
  await expect(p.locator(".aldente-card")).toHaveCount(5);
});

test("Alt-drag duplicates a box selection and a frame with its members once", async ({
  page: p,
}) => {
  const colors = card(p, "colors"),
    waves = card(p, "wave");
  const a = await box(colors),
    b = await box(waves);
  await p.keyboard.down("Shift");
  await p.mouse.move(a.x - 15, a.y - 12);
  await p.mouse.down();
  await p.mouse.move(b.x + 80, b.y + 60, { steps: 12 });
  await p.mouse.up();
  await p.keyboard.up("Shift");
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
  const copy = async (x: number, y: number, count: number) => {
    await p.keyboard.down("Alt");
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 80, y + 63, { steps: 10 });
    await expect(p.locator(".aldente-copy-preview")).toHaveCount(count);
    await p.mouse.up();
    await p.keyboard.up("Alt");
  };
  await copy(a.x + 40, a.y + 14, 2);
  await expect(p.locator(".aldente-card")).toHaveCount(6);
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(2);
  await p.getByTitle("Undo").click();
  await p.getByTitle("Frame selection").click();
  await p.mouse.click(84, 150);
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(0);
  const header = p.locator(".aldente-backdrop .aldente-header");
  await header.hover({ position: { x: 50, y: 14 } });
  const frame = await box(header);
  await copy(frame.x + 50, frame.y + 14, 3);
  await expect(p.locator(".aldente-backdrop")).toHaveCount(2);
  await expect(p.locator(".aldente-card")).toHaveCount(8);
  await expect(p.locator(".aldente-card.chosen")).toHaveCount(3);
  await p.getByTitle("Undo").click();
  await expect(p.locator(".aldente-backdrop")).toHaveCount(1);
  await expect(p.locator(".aldente-card")).toHaveCount(5);
});
