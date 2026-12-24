import { test, expect, type Locator } from "@playwright/test";
test("custom socket coordinates and field interaction survive zoom", async ({
  page: p,
}) => {
  await p.goto("/test/fixture.html");
  const card = p.locator(".custom"),
    socket = p.getByLabel("Signal");
  await expect(card).toBeVisible();
  const rect = await card.boundingBox(),
    point = await socket.boundingBox();
  if (!rect || !point) throw Error("Missing geometry");
  expect(point.x + point.width / 2 - rect.x).toBeCloseTo(225 * 1.25, 0);
  expect(point.y + point.height / 2 - rect.y).toBeCloseTo(90 * 1.25, 0);
  await p.getByRole("button", { name: "Increase Gain" }).click();
  await expect(p.locator("output")).toHaveText("4");
  await expect(card).not.toHaveClass(/chosen/);
  const sink = p.getByLabel("Receive");
  const dots = () =>
    p
      .locator(".react-flow__handle")
      .evaluateAll((handles) =>
        handles.map((h) => h.querySelector(".aldente-socket-dot") !== null),
      );
  await expect.poll(dots).toEqual([false, false]);
  await socket.click();
  await expect.poll(dots).toEqual([false, false]);
  await p.keyboard.press("Escape");
  await sink.click();
  await expect(p.locator(".react-flow__edge")).toHaveCount(0);
  await socket.click();
  await expect(p.locator(".react-flow__edge")).toHaveCount(1);
  await expect.poll(dots).toEqual([true, true]);
  await sink.click({ button: "right" });
  await expect.poll(dots).toEqual([false, false]);
  await expect(p.locator(".react-flow__edge")).toHaveCount(0);
});

test("one live input follows its row, closed group and folded node at zoom", async ({
  page: p,
}) => {
  await p.goto("/test/fixture.html");
  const sink = p.getByLabel("Receive");
  const group = p.getByText("Parameters");
  const edge = p.locator(".react-flow__edge-path");
  const check = async (inline: boolean) => {
    await expect(sink).toHaveCount(1);
    await expect(sink).toBeVisible();
    await expect(
      p.locator(".aldente-input-slot .react-flow__handle"),
    ).toHaveCount(inline ? 1 : 0);
    await expect(sink).toHaveAttribute("data-connected", "true");
    await expect
      .poll(() =>
        edge.evaluate((el) => {
          const path = el as SVGPathElement;
          const end = path
            .getPointAtLength(path.getTotalLength())
            .matrixTransform(path.getScreenCTM());
          const rect = document
            .querySelector(".react-flow__handle.target")
            ?.getBoundingClientRect();
          return rect
            ? Math.hypot(end.x - rect.left, end.y - rect.top - rect.height / 2)
            : Infinity;
        }),
      )
      .toBeLessThan(1);
  };
  await group.click();
  await expect(
    p.locator(".aldente-input-slot .react-flow__handle"),
  ).toHaveCount(1);
  await p.getByLabel("Signal").dragTo(sink);
  await check(true);
  await group.click();
  await check(false);
  await group.click();
  await check(true);
  await p.getByRole("button", { name: "Collapse Sink" }).click();
  await check(false);
  await p.getByRole("button", { name: "Expand Sink" }).click();
  await check(true);
  await sink.click({ button: "right" });
  await expect(edge).toHaveCount(0);
});

test("socket and switch stay centered at fractional scale", async ({
  page,
}) => {
  await page.goto("/test/fixture.html");
  const socket = page.getByLabel("Signal");
  await socket.dragTo(page.getByLabel("Receive"));
  await expect(socket.locator(".aldente-socket-dot")).toBeVisible();
  await page.addStyleTag({ content: "html { zoom: 1.2 }" });

  const bounds = async (part: Locator) => {
    const box = await part.boundingBox();
    if (!box) throw Error("Missing geometry");
    return { ...box, cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
  };
  const handle = await bounds(socket);
  for (const part of [".aldente-socket-ring", ".aldente-socket-dot"]) {
    const shape = await bounds(socket.locator(part));
    expect(shape.width).toBeGreaterThan(0);
    expect(shape.width).toBeCloseTo(shape.height);
    expect(shape.cx).toBeCloseTo(handle.cx);
    expect(shape.cy).toBeCloseTo(handle.cy);
  }

  const toggle = page.getByRole("switch", { name: "Enabled" });
  const track = await bounds(toggle.locator("rect"));
  for (const checked of [false, true]) {
    if (checked) await toggle.press("Space");
    await expect(toggle).toBeChecked({ checked });
    const thumb = await bounds(toggle.locator("circle"));
    expect(thumb.cy).toBeCloseTo(track.cy);
    const inset = track.height / 2;
    expect(thumb.cx).toBeCloseTo(
      track.x + (checked ? track.width - inset : inset),
    );
  }
});

test("ordered bottom sockets stay on the lower edge when resized and folded", async ({
  page,
}) => {
  await page.goto("/test/fixture.html?bottom");
  const next = page.getByLabel("Next", { exact: true });
  const back = page.getByLabel("Back", { exact: true });
  const card = page.locator(".aldente-card").filter({ has: back });
  const edge = page.locator(".react-flow__edge-path");
  await next.dragTo(back);
  for (const state of ["Collapse Processor", "Expand Processor"]) {
    const box = await card.boundingBox();
    const a = await next.boundingBox();
    const b = await back.boundingBox();
    if (!box || !a || !b) throw Error("Missing bottom sockets");
    expect(a.x + a.width / 2).toBeCloseTo(box.x + box.width / 4, 0);
    expect(b.x + b.width / 2).toBeCloseTo(box.x + (box.width * 3) / 4, 0);
    expect(b.y).toBeCloseTo(a.y);
    expect(box.y + box.height - a.y - a.height / 2).toBeCloseTo(10 * 1.25, 0);
    await expect
      .poll(() =>
        edge.evaluate((el) => {
          const path = el as SVGPathElement;
          const matrix = path.getScreenCTM();
          const start = path.getPointAtLength(0).matrixTransform(matrix);
          const end = path
            .getPointAtLength(path.getTotalLength())
            .matrixTransform(matrix);
          const sockets = document.querySelectorAll(
            ".aldente-bottom-ports .react-flow__handle",
          );
          return Math.max(
            ...[start, end].map((point, i) => {
              const rect = sockets.item(i).getBoundingClientRect();
              return Math.hypot(
                point.x - rect.x - rect.width / 2,
                point.y - rect.bottom,
              );
            }),
          );
        }),
      )
      .toBeLessThan(1);
    await page.getByRole("button", { name: state }).click();
  }
  await back.click({ button: "right" });
  await expect(edge).toHaveCount(0);
});
