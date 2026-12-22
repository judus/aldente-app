import { test, expect } from "@playwright/test";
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
        handles.map((h) => getComputedStyle(h, "::before").content !== "none"),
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
