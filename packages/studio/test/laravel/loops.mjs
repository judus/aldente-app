import { resolve } from "node:path";
import { expect } from "@playwright/test";
import { button, block, wire, importGraph } from "./graph.mjs";

export async function checkLoops(page) {
  await button(page, "New workflow").click();
  await button(page, "Add node").click();
  await page.getByLabel("Search nodes").fill("For Each");
  await page.getByLabel("Search nodes").press("Enter");
  await expect(page.locator(".aldente-card")).toHaveCount(1);
  const send = page.locator('.out [aria-label="Send"]');
  const back = page.locator('.in [aria-label="Return"]');
  const bottom = page.locator(".aldente-bottom-ports .react-flow__handle");
  await expect(bottom).toHaveCount(4);
  expect(
    await bottom.evaluateAll((ports) =>
      ports.map((p) => p.getAttribute("aria-label")),
    ),
  ).toEqual(["Send", "Index", "Count", "Return"]);
  for (const handle of await bottom.all())
    await expect(handle).toHaveClass(/react-flow__handle-bottom/);
  await expect(page.getByLabel("Collection", { exact: true })).toHaveClass(
    /react-flow__handle-left/,
  );
  await expect(page.getByLabel("Results", { exact: true })).toHaveClass(
    /react-flow__handle-right/,
  );
  await send.dragTo(back);
  await expect(page.locator(".react-flow__edge")).toHaveCount(1);
  await expect
    .poll(
      async () =>
        (await page.locator(".react-flow__edge-path").boundingBox())?.height,
    )
    .toBeGreaterThan(20);
  const header = (text) =>
    page.locator(".aldente-header").filter({ hasText: text });
  const collapse = async () => {
    await header("For Each").click({
      button: "right",
      position: { x: 50, y: 15 },
    });
    await button(page, "Collapse loop into composition").click();
    await page.getByLabel("Composition name").fill("Process rows");
    await button(page, "Create").click();
    await expect(header("Process rows")).toBeVisible();
  };
  await collapse();
  await expect(page.locator(".aldente-card")).toHaveCount(1);
  await expect(page.locator(".aldente-card")).toContainText("Collection");
  await expect(page.locator(".aldente-card")).toContainText("Results");
  await importGraph(
    page,
    "Loop rows",
    [
      block("db", "database_query", 0, 0, {
        sql: "SELECT 'North' AS name UNION ALL SELECT 'Sea'",
      }),
      block("send", "for_each", 400, 0),
      block("pick", "json_extract", 400, 240, { pointer: "/name" }),
      block("encode", "json_encode", 800, 0),
      block("out", "output_text", 1200, 0),
    ],
    [
      wire("db", "rows", "send", "collection"),
      wire("send", "send", "pick", "document"),
      wire("pick", "text", "send", "return"),
      wire("send", "results", "encode", "value"),
      wire("encode", "json", "out", "text"),
    ],
  );
  const checkRows = async (pause = false) => {
    if (pause) {
      await button(page, "Trace execution").click();
      await button(page, "Pause after JSON Extract").click();
    }
    await button(page, "Queue").click();
    if (pause) {
      for (const row of ["1 / 2", "2 / 2"]) {
        await expect(page.locator(".monitor")).toContainText(row);
        await expect(header("For Each")).toContainText(row);
        await expect(
          page.getByLabel("Inspect iteration").locator("option:checked"),
        ).toContainText(row);
        await button(page, "Continue").click();
      }
    }
    await expect(page.locator(".monitor .release pre")).toHaveText(
      '["North","Sea"]',
    );
    await expect(page.locator(".monitor")).toContainText("completed · 5/5");
    if (pause) {
      await button(page, "Remove breakpoint JSON Extract").click();
      await button(page, "Trace execution").click();
    }
    await button(page, "Close panel").click();
    await button(page, "Fit graph").click();
  };
  await button(page, "Fit graph").click();
  await checkRows(true);
  await collapse();
  await expect(page.locator(".aldente-card")).toHaveCount(4);
  await checkRows();
  await header("Process rows").click({
    button: "right",
    position: { x: 42, y: 12 },
  });
  await button(page, "Expand loop").click();
  await expect(page.locator(".aldente-card")).toHaveCount(5);
  await checkRows();
  await importGraph(
    page,
    "Flatten groups",
    [
      block("groups", "json_decode", 0, 0, { json: "[[1,2],[],[3]]" }),
      block("outer", "for_each", 360, 0),
      block("inner", "for_each", 360, 240),
      block("flat", "flatten", 800, 0),
      block("encode", "json_encode", 1180, 0),
      block("out", "output_text", 1540, 0),
    ],
    [
      wire("groups", "document", "outer", "collection"),
      wire("outer", "send", "inner", "collection"),
      wire("inner", "send", "inner", "return"),
      wire("inner", "results", "outer", "return"),
      wire("outer", "results", "flat", "collection"),
      wire("flat", "results", "encode", "value"),
      wire("encode", "json", "out", "text"),
    ],
  );
  await button(page, "Auto arrange").click();
  await button(page, "Apply layout").click();
  await button(page, "Trace execution").click();
  await button(page, "Queue").click();
  await expect(page.locator(".monitor .release pre")).toHaveText("[1,2,3]");
  const nested = page.getByLabel("Inspect iteration");
  await expect(nested.locator("option")).toHaveCount(6);
  await nested.selectOption({ index: 1 });
  await expect(nested.locator("option:checked")).toContainText(
    "1 / 3 → For Each · 1 / 2",
  );
  await button(page, "Trace execution").click();

  await page
    .locator("input[type=file]")
    .setInputFiles(resolve("examples/Select-SQLite.aldente.json"));
  await expect(page.getByRole("tab", { selected: true })).toContainText(
    "Select-SQLite",
  );
  const selectCard = page
    .locator(".aldente-card")
    .filter({ has: page.getByText("Select", { exact: true }) });
  await expect(selectCard.getByLabel("Socket type")).toContainText(
    "Auto · string",
  );
  await expect(selectCard.getByRole("switch")).toBeDisabled();
  await button(page, "Trace execution").click();
  await button(page, "Queue").click();
  await expect(page.locator(".monitor .release pre")).toHaveText(
    '["North","Sand"]',
  );
  const iterations = page.getByLabel("Inspect iteration");
  await expect(iterations.locator("option")).toHaveCount(2);
  const cable = page
    .locator(".aldente-segment title")
    .filter({ hasText: "Sand" });
  await expect(cable.first()).toBeAttached();
  await iterations.selectOption({ index: 0 });
  await expect(
    page.locator(".aldente-segment title").filter({ hasText: "North" }).first(),
  ).toBeAttached();
  await expect(selectCard.locator("[data-inspected=executed]")).toContainText(
    "ms",
  );
  await page
    .locator('.react-flow__node[data-id="match"] textarea')
    .fill("Changed");
  await expect(page.locator(".aldente-segment title")).toHaveCount(0);
  await page
    .locator("input[type=file]")
    .setInputFiles(resolve("examples/Trace-SQLite.aldente.json"));
  await expect(page.getByRole("tab", { selected: true })).toContainText(
    "Trace-SQLite",
  );
  await button(page, "Auto arrange").click();
  await button(page, "Apply layout").click();
  await button(page, "Fit graph").click();
  await button(page, "Queue").click();
  await expect(page.locator(".monitor .release pre")).toHaveText(
    '["South","Sand"]',
  );
  const state = (id) =>
    page.locator('.react-flow__node[data-id="' + id + '"] .breakpoint');
  await expect(page.locator(".monitor .outcome")).toContainText("Use South");
  await expect(state("south")).toHaveAttribute("data-inspected", "skipped");
  await expect(state("sand")).toHaveAttribute("data-inspected", "executed");
  await expect(
    page
      .locator(".aldente-segment title")
      .filter({ hasText: "Inactive" })
      .first(),
  ).toBeAttached();
  await iterations.selectOption({ index: 0 });
  await expect(state("south")).toHaveAttribute("data-inspected", "executed");
  await expect(page.locator(".monitor .outcome")).toContainText("Use Sand");
  await expect(state("sand")).toHaveAttribute("data-inspected", "skipped");
  await expect(
    page.locator(".aldente-segment title").filter({ hasText: "South" }).first(),
  ).toBeAttached();
}
