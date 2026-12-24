import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function replace(p: Page, source: string) {
  await p.locator(".cm-content").click();
  await p.keyboard.press("Control+a");
  await p.keyboard.insertText(source);
}
async function save(p: Page) {
  await p.keyboard.press("Control+s");
  await expect(p.locator(".source-status")).toContainText("Saved in browser");
}
async function create(p: Page, starter = "value") {
  await button(p, "Node library").click();
  await button(p, "New TypeScript node").click();
  await p.getByLabel("Node name").fill("Word tools");
  await p.getByLabel("Starting point").selectOption(starter);
  await button(p, "Open editor").click();
  await expect(p.locator(".cm-content")).toContainText("word_tools_v1");
}
async function exportSource(p: Page) {
  const started = p.waitForEvent("download");
  await button(p, "Export .ts").click();
  const download = await started;
  expect(download.suggestedFilename()).toBe("word_tools_v1.ts");
  return readFile(await download.path(), "utf8");
}
async function importSource(p: Page, source: string) {
  const chooser = p.waitForEvent("filechooser");
  await button(p, "Import TypeScript node").click();
  await (
    await chooser
  ).setFiles({
    name: "WordTools.ts",
    mimeType: "text/plain",
    buffer: Buffer.from(source),
  });
  await expect(button(p, "Install node")).toBeVisible();
}
async function open(p: Page) {
  await p.goto("/");
  await expect(p.locator(".poster")).toBeVisible();
  await button(p, "New workflow").click();
}

test("TypeScript diagnostics, completion, offline execution and saved edits survive reload", async ({
  page: p,
}) => {
  await open(p);
  await p.context().setOffline(true);
  await create(p);
  const raw = await exportSource(p);
  await replace(p, raw.split("ctx.getString")[0] + "ctx.");
  await p.keyboard.press("Control+Space");
  await expect(p.locator(".cm-tooltip-autocomplete")).toContainText(
    "getString",
  );
  await p.keyboard.press("Escape");
  await replace(p, raw.replace("ctx.getString", "ctx.missing"));
  await button(p, "Save source").click();
  await expect(p.getByRole("alert")).toContainText("Property 'missing'");
  const original = raw.replace(
    "return { result: text };",
    'ctx.emit({kind:"output",id:ctx.id,title:"Test",value:text.toUpperCase()}); return {result:text};',
  );
  await replace(p, original);
  await save(p);
  await button(p, "Add to workflow").click();
  await p.locator(".aldente-card textarea").fill("Sea");
  await button(p, "Run").click();
  await expect(p.locator(".release pre")).toHaveText("SEA");
  await p.context().setOffline(false);
  await p.reload();
  await expect(p.locator(".aldente-card textarea")).toHaveValue("Sea");
  await p.locator(".aldente-header").click({ button: "right" });
  await button(p, "Edit TypeScript source").click();
  expect(await exportSource(p)).toBe(original);
  await replace(p, original.replace("text.toUpperCase()", '"Sand"'));
  await save(p);
  await button(p, "Done").click();
  await button(p, "Run").click();
  await expect(p.locator(".release pre").first()).toHaveText("Sand");
  await button(p, "Workflow").click();
  const started = p.waitForEvent("download");
  await button(p, "Export JSON").click();
  const json = await readFile(await (await started).path(), "utf8");
  expect(json).toContain("word_tools_v1");
  expect(json).not.toContain("Sand");
  expect(json).not.toContain("execute");
});

test("exported source needs approval in another profile and wires into standard nodes", async ({
  page: p,
  browser,
}) => {
  await open(p);
  await create(p, "controls");
  await save(p);
  const source = await exportSource(p);
  await button(p, "Add to workflow").click();
  await expect(p.getByLabel("Case", { exact: true })).toBeVisible();
  await expect(p.getByLabel("Copies", { exact: true })).toBeVisible();
  const other = await browser.newPage();
  try {
    await open(other);
    await button(other, "Node library").click();
    await expect(button(other, "Edit word_tools_v1.ts")).toHaveCount(0);
    await importSource(other, source);
    await other.keyboard.press("Control+s");
    await expect(button(other, "Install node")).toBeVisible();
    await button(other, "Cancel").click();
    await button(other, "Discard").click();
    await expect(button(other, "Edit word_tools_v1.ts")).toHaveCount(0);
    await importSource(other, source);
    await button(other, "Install node").click();
    await expect(button(other, "Add to workflow")).toBeVisible();
    await button(other, "Done").click();
    await expect(button(other, "Edit word_tools_v1.ts")).toHaveCount(1);
    await other.locator('input[accept*=".json"]').setInputFiles({
      name: "Example.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          format: 1,
          definitions: [],
          root: {
            nodes: [
              {
                id: "a",
                type: "text_v1",
                values: { text: "Sea" },
                position: { x: 0, y: 0 },
              },
              {
                id: "b",
                type: "word_tools_v1",
                values: { mode: "upper" },
                position: { x: 360, y: 0 },
              },
              {
                id: "c",
                type: "output_text_v1",
                values: {},
                position: { x: 720, y: 0 },
              },
            ],
            cables: [
              {
                from: { node: "a", port: "result" },
                to: { node: "b", port: "text" },
              },
              {
                from: { node: "b", port: "result" },
                to: { node: "c", port: "text" },
              },
            ],
          },
        }),
      ),
    });
    await expect(other.locator(".react-flow__edge")).toHaveCount(2);
    await button(other, "Run").click();
    await expect(other.locator(".release pre")).toHaveText("SEA SEA");
    await button(other, "Node library").click();
    await button(other, "Edit word_tools_v1.ts").click();
    await replace(other, source.replace('id: "result"', 'id: "renamed"'));
    await button(other, "Save source").click();
    await expect(other.getByRole("alert")).toContainText("invalidate");
    await button(other, "Cancel").click();
    await button(other, "Discard").click();
    await importSource(other, source);
    await button(other, "Install node").click();
    await expect(other.getByRole("alert")).toContainText("already exists");
  } finally {
    await other.close();
  }
});

test("reject executable schemas and duplicate ports before installation", async ({
  page: p,
}) => {
  await open(p);
  await create(p, "transform");
  const raw = await exportSource(p);
  await replace(p, raw.replace('"Custom"', '"Custom".toUpperCase()'));
  await button(p, "Save source").click();
  await expect(p.getByRole("alert")).toContainText("literal data");
  await replace(
    p,
    raw.replace(
      "outputs: [",
      'outputs: [{id:"result",label:"Duplicate",signal:"string"},',
    ),
  );
  await button(p, "Save source").click();
  await expect(p.getByRole("alert")).toContainText("Duplicate output");
  await replace(p, raw);
  await save(p);
  await button(p, "Done").click();
  await expect(button(p, "Edit word_tools_v1.ts")).toHaveCount(1);
});

test("a stale editor cannot overwrite the installed module in another window", async ({
  page: p,
  context,
}) => {
  await open(p);
  await create(p);
  const raw = await exportSource(p);
  await save(p);
  await button(p, "Done").click();
  const other = await context.newPage();
  await other.goto("/");
  await button(other, "Node library").click();
  await button(other, "Edit word_tools_v1.ts").click();
  await button(p, "Edit word_tools_v1.ts").click();
  const updated = raw.replace("Hello AlDente", "First edit");
  await replace(p, updated);
  await save(p);
  await replace(other, raw.replace("Hello AlDente", "Stale edit"));
  await button(other, "Save source").click();
  await expect(other.getByRole("alert")).toContainText("another window");
  await other.close();
  await p.reload();
  await button(p, "Node library").click();
  await button(p, "Edit word_tools_v1.ts").click();
  expect(await exportSource(p)).toBe(updated);
});
