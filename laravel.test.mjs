import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { once } from "node:events";
import { chromium, expect } from "@playwright/test";

// Two vector pages with distinct fills, including a real cross-reference table.
function samplePdf() {
  const page = (content) =>
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 120] /Resources << >> /Contents " +
    content +
    " 0 R >>";
  const fill = (rgb) => {
    const data = rgb + " rg 0 0 100 120 re f\n";
    return "<< /Length " + data.length + " >>\nstream\n" + data + "endstream";
  };
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>",
    page(5),
    page(6),
    fill("1 0 0"),
    fill("0 0 1"),
  ];
  let pdf = "%PDF-1.4\n",
    xref = "xref\n0 7\n0000000000 65535 f \n";
  objects.forEach((object, i) => {
    xref += String(pdf.length).padStart(10, "0") + " 00000 n \n";
    pdf += i + 1 + " 0 obj\n" + object + "\nendobj\n";
  });
  return Buffer.from(
    pdf +
      xref +
      "trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n" +
      pdf.length +
      "\n%%EOF\n",
  );
}

test("standalone Studio uses the Laravel package and survives a new browser profile", async (t) => {
  const cwd = resolve("../standalone");
  const dir = mkdtempSync(join(tmpdir(), "werft-host-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const origin = "http://127.0.0.1:8021";
  const env = {
    ...process.env,
    APP_ENV: "production",
    OPENAI_API_KEY: "test-only",
    APP_DEBUG: "false",
    APP_KEY: "base64:" + randomBytes(32).toString("base64"),
    APP_URL: origin,
    AUTH_MODEL: "Werft\\Studio\\User",
    DB_CONNECTION: "sqlite",
    LARAVEL_STORAGE_PATH: join(dir, "storage"),
    WERFT_NODE_DIRECTORY: join(dir, "nodes"),
    DB_DATABASE: join(dir, "test.sqlite"),
    DB_URL: "",
    SESSION_DRIVER: "cookie",
    CACHE_STORE: "file",
    LOG_CHANNEL: "stderr",
    VIEW_COMPILED_PATH: dir,
    APP_CONFIG_CACHE: join(dir, "config.php"),
    APP_ROUTES_CACHE: join(dir, "routes.php"),
  };
  writeFileSync(env.DB_DATABASE, "");
  for (const cmd of [["migrate", "--force"], ["route:cache"], ["config:cache"]])
    execFileSync("php", ["artisan", ...cmd], { env, cwd });
  const worker = spawn("php", ["artisan", "werft:work"], {
    cwd,
    env,
    detached: true,
  });
  worker.stdout.resume();
  worker.stderr.on("data", (data) => {
    stderr += data;
  });
  t.after(async () => {
    if (worker.exitCode === null) {
      process.kill(-worker.pid, "SIGTERM");
      await once(worker, "exit");
    }
  });
  const child = spawn(
    "php",
    [
      "-S",
      "127.0.0.1:8021",
      "../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php",
    ],
    { cwd: join(cwd, "public"), env },
  );
  let stderr = "";
  child.stderr.on("data", (data) => {
    stderr += data;
  });
  child.stdout.resume();
  t.after(async () => {
    if (t.passed === false)
      console.error(
        stderr
          .split("\n")
          .filter((line) => line.includes("ERROR"))
          .join("\n")
          .slice(-900),
      );
    if (child.exitCode === null) {
      child.kill();
      await once(child, "exit");
    }
  });
  const browser = await chromium.launch({
    channel: process.env.PW_CHANNEL ?? "chrome",
  });
  t.after(() => browser.close());
  if (child.exitCode !== null) throw Error(stderr);
  const password = randomBytes(18).toString("hex");
  async function open(setup) {
    const p = await browser.newPage({ viewport: { width: 1480, height: 920 } });
    p.setDefaultTimeout(5000);
    p.on("pageerror", (err) => {
      throw err;
    });
    p.on("response", (r) => {
      if (r.status() >= 400) console.error(r.status(), r.url());
    });
    await p.goto(origin);
    await p.getByLabel("Email").fill("owner@example.test");
    await p.getByLabel("Password", { exact: true }).fill(password);
    if (setup) await p.getByLabel("Confirm password").fill(password);
    await p
      .getByRole("button", { name: setup ? "Create account" : "Sign in" })
      .click();
    await expect(p.getByRole("tab")).toBeVisible();
    return p;
  }
  const p = await open(true);
  await t.test(
    "MCP requires a scoped, revocable bearer token even from a signed-in browser",
    async () => {
      const endpoint = origin + "/werft/mcp";
      const data = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
      const headers = { Accept: "application/json" };
      const session = await p.request.post(endpoint, { data, headers });
      expect(session.status()).toBe(401);
      const command = (...flags) =>
        execFileSync("php", ["artisan", "werft:mcp-key", "test", ...flags], {
          env,
          cwd,
        });
      const path = join(dir, "storage", "mcp", "test.token");
      const request = (token, extra = {}) =>
        p.request.post(endpoint, {
          data,
          headers: { ...headers, Authorization: "Bearer " + token, ...extra },
        });
      command();
      expect(statSync(path).mode & 0o777).toBe(0o600);
      const read = readFileSync(path, "utf8");
      const restricted = await request(read);
      expect(restricted.status()).toBe(200);
      const readable = (await restricted.json()).result.tools.map(
        (t) => t.name,
      );
      expect(readable).toHaveLength(14);
      expect(readable).toEqual(
        expect.arrayContaining([
          "discover",
          "get_documentation",
          "list_workflows",
          "validate_workflow",
        ]),
      );
      expect(readable).not.toContain("create_workflow");
      expect(readable).not.toContain("run_workflow");
      expect(readable).not.toContain("read_node_source");
      const call = (token, name, args) =>
        p.request.post(endpoint, {
          headers: { ...headers, Authorization: "Bearer " + token },
          data: {
            jsonrpc: "2.0",
            method: "tools/call",
            id: 2,
            params: { name, arguments: args },
          },
        });
      const workflows = await call(read, "list_workflows", { offset: 0 });
      expect((await workflows.json()).result.structuredContent.items).toEqual(
        [],
      );
      expect(
        (await request(read, { "X-Forwarded-For": "127.0.0.1" })).status(),
      ).toBe(403);
      command("--revoke");
      expect((await request(read)).status()).toBe(401);
      command("--write", "--run", "--source");
      const developer = readFileSync(path, "utf8");
      const permitted = (
        await (await request(developer)).json()
      ).result.tools.map((t) => t.name);
      expect(permitted).toHaveLength(25);
      expect(permitted).toContain("create_node");
      expect(permitted).not.toContain("delete_workflow");
      expect(permitted).not.toContain("delete_node");
      const forbidden = await call(developer, "delete_node", {
        name: "MissingNode",
        revision: "0".repeat(64),
      });
      expect((await forbidden.json()).error.code).toBe(-32602);
      command("--revoke");
      command("--write", "--run", "--source", "--delete");
      const full = await request(readFileSync(path, "utf8"));
      expect(full.status()).toBe(200);
      const tools = (await full.json()).result.tools.map((t) => t.name);
      expect(tools.sort()).toEqual(
        [...permitted, "delete_node", "delete_workflow"].sort(),
      );
      command("--revoke");
    },
  );
  await expect(p.locator("footer")).toContainText("Unsaved");
  const button = (page, name) =>
    page.getByRole("button", { name, exact: true });
  async function expose(page, names, index = 0) {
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
  await p.keyboard.press("Control+k");
  await expect(
    p.locator(".entry").filter({ hasText: "Save text" }),
  ).toHaveCount(1);
  await p.getByLabel("Search nodes").fill("Text");
  await p.keyboard.press("Enter");
  await p
    .getByLabel("Text", { exact: true })
    .filter({ visible: true })
    .last()
    .fill("  Werft  ");
  const socket = await p.locator('.out [aria-label="Result"]').boundingBox();
  await p.mouse.move(socket.x + socket.width / 2, socket.y + socket.height / 2);
  await p.mouse.down();
  await p.mouse.move(1150, 460, { steps: 10 });
  await p.mouse.up();
  await p
    .locator(".entry")
    .filter({ hasText: "Change case" })
    .getByRole("button")
    .click();
  await expect(p.locator(".react-flow__edge")).toHaveCount(1);
  await expose(p, ["answer"], 1);
  await p.getByTitle("Create composition").click();
  await p.getByLabel("Composition name").fill("Transform");
  await button(p, "Create").click();
  await p
    .locator(".wg-header")
    .filter({ hasText: "Transform" })
    .click({ button: "right" });
  await p.locator(".pop").getByText("Save to composition library").click();
  await button(p, "Publish v1").click();
  await expect(p.locator(".release")).toContainText("Transform");
  await p.keyboard.press("Control+s");
  await p.getByLabel("Workflow name").fill("Saved workflow");
  await p
    .locator("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(p.locator("footer")).toContainText("Saved on server");
  const q = await open(false);
  await expect(q.getByRole("tab")).toContainText("Saved workflow");
  await button(q, "Pause after Text").click();
  await button(q, "Queue").click();
  await expect(button(q, "Continue")).toBeVisible();
  await expect(q.locator(".monitor")).toContainText("Werft");
  await button(q, "Step").click();
  await expect(q.locator(".monitor")).toContainText("WERFT");
  await button(q, "Continue").click();
  await expect(q.locator(".release pre")).toHaveJSProperty(
    "textContent",
    "  WERFT  ",
  );

  await button(q, "Workflow interface").click();
  await q.getByLabel("Public name").fill("message");
  await button(q, "Expose").click();
  await expect(button(q, "Remove message")).toBeVisible();
  await q.keyboard.press("Control+s");
  await expect(q.locator("footer")).toContainText("Saved on server");
  await button(q, "Create key").click();
  await button(q, "Confirm create").click();
  const headers = {
    Authorization:
      "Bearer " + (await q.getByLabel("Workflow key").inputValue()),
    Accept: "application/json",
  };
  const api = origin + "/werft/api";
  const [workflow] = await (
    await fetch(api + "/workflows", { headers })
  ).json();
  const remote = api + "/workflows/" + workflow.id;
  const schema = await (await fetch(remote + "/schema", { headers })).json();
  expect(schema.inputs[0].name).toBe("message");
  const response = await fetch(remote + "/runs", {
    headers: { ...headers, "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify({ inputs: { message: "remote hello" } }),
  });
  expect(response.status).toBe(202);
  const remoteRun = api + "/runs/" + (await response.json()).id;
  await expect
    .poll(
      async () => (await (await fetch(remoteRun, { headers })).json()).status,
    )
    .toBe("completed");
  const values = await (
    await fetch(remoteRun + "/outputs", { headers })
  ).json();
  expect(values[0]).toMatchObject({ id: "answer", value: "REMOTE HELLO" });
  await button(q, "Revoke").click();
  await button(q, "Confirm revoke").click();
  await expect(
    q.getByRole("status").filter({ hasText: "Key revoked" }),
  ).toBeVisible();
  expect((await fetch(remoteRun, { headers })).status).toBe(401);
  await button(q, "Queue options").click();
  await q.getByLabel("Copies").fill("2");
  await q.getByLabel("message", { exact: true }).fill("Batch");
  await button(q, "Queue 2 copies").click();
  await expect(button(q, "Continue")).toBeVisible();
  await expect(q.locator(".monitor")).toContainText("Batch");
  await expect(q.locator(".job").filter({ hasText: "queued" })).toHaveCount(1);
  await button(q, "Pause after Transform").click();
  await expect(button(q, "Remove breakpoint Transform")).toBeVisible();
  await button(q, "Continue").click();
  await expect(q.locator(".monitor")).toContainText("BATCH");
  await button(q, "Cancel run").click();
  await expect(q.locator(".monitor")).toContainText("cancelled");
  await q.locator(".job").filter({ hasText: "paused" }).click();
  await button(q, "Continue").click();
  await expect(q.locator(".release pre")).toHaveText("BATCH");
  await button(q, "Composition library").click();
  await expect(q.locator(".release")).toContainText("Transform");
  await button(q, "New workflow").click();
  await button(q, "Add linked").click();
  await expect(q.locator(".linked")).toContainText("v1");
  await expect(q.locator("footer")).toContainText("Draft on server");
  await button(p, "New workflow").click();
  await expect(p.getByRole("alert")).toContainText("Another session");
  await q.reload();
  await expect(q.locator(".linked")).toContainText("v1");
  await button(q, "Queue").click();
  await expect(q.getByRole("alert")).toContainText("Connect");
  await button(q, "Dismiss").click();
  await button(q, "New workflow").click();
  await button(q, "Node library").click();
  await button(q, "New PHP node").click();
  await q.getByLabel("Node name").fill("Wave Greeting");
  await button(q, "Open editor").click();
  const cm = q.locator(".cm-content");
  await expect(cm).toContainText("final class WaveGreeting");
  await button(q, "Save source").click();
  await expect(q.getByRole("dialog")).toContainText("Saved on server");
  const path = join(env.WERFT_NODE_DIRECTORY, "WaveGreeting.php");
  const original = readFileSync(path, "utf8");
  expect(original).toContain(
    "return ['result' => $context->getString('text')];",
  );
  await button(q, "Add to workflow").click();
  await expect(q.locator(".wg-header")).toHaveText("Wave Greeting");
  await expose(q, ["answer"]);
  await button(q, "Queue").click();
  await expect(q.locator(".release pre")).toHaveText("Hello Werft");
  await q.locator(".wg-header").click({ button: "right" });
  await button(q, "Edit PHP source").click();
  async function replace(source) {
    await cm.click();
    await q.keyboard.press("Control+a");
    await q.keyboard.insertText(source);
    await q.keyboard.press("Control+s");
  }
  await replace(
    original.replace(
      "return ['result' => $context->getString('text')];",
      "return +;",
    ),
  );
  await expect(q.locator(".source-error")).toContainText("Line");
  expect(readFileSync(path, "utf8")).toBe(original);
  const modified = original.replace(
    "return ['result' => $context->getString('text')];",
    "return ['result' => strtoupper($context->getString('text'))];",
  );
  await replace(modified);
  await expect(q.getByRole("dialog")).toContainText("Saved on server");
  expect(readFileSync(path, "utf8").trim()).toBe(modified.trim());
  await button(q, "Done").click();
  await button(q, "Queue").click();
  await expect(q.locator(".release pre").first()).toHaveText("HELLO WERFT");
  await expect(q.locator("footer")).toContainText("Draft on server");
  await q.reload();
  await expect(q.locator(".wg-header")).toHaveText("Wave Greeting");
  await button(q, "Node library").click();
  await button(q, "Edit WaveGreeting.php").click();
  await expect(cm).toContainText("strtoupper");
  writeFileSync(path, original);
  await replace(modified.replace("strtoupper", "strtolower"));
  await expect(q.locator(".source-error")).toContainText("changed on disk");
  expect(readFileSync(path, "utf8")).toBe(original);
  await q.keyboard.press("Escape");
  await button(q, "Discard").click();
  await expect(q.getByRole("dialog")).toHaveCount(0);

  await button(q, "New workflow").click();
  await button(q, "New PHP node").click();
  await q.getByLabel("Node name").fill("Repeat Text");
  await q.getByLabel("Starting point").selectOption("controls");
  await button(q, "Open editor").click();
  await button(q, "Save source").click();
  await button(q, "Add to workflow").click();
  const card = q.locator(".wg-body");
  await card.getByLabel("Mode").selectOption("upper");
  await card.getByRole("slider", { name: "Copies" }).press("ArrowRight");
  await card.getByRole("slider", { name: "Spacing" }).press("ArrowRight");
  await expose(q, ["text", "length"]);
  await button(q, "Queue").click();
  await expect(q.locator(".release pre")).toHaveText([
    "WERFT  WERFT  WERFT",
    "19",
  ]);
  await expect(q.locator("footer")).toContainText("Draft on server");
  await q.reload();
  await expect(card.getByRole("slider", { name: "Copies" })).toHaveValue("3");
  await expect(card.getByRole("slider", { name: "Spacing" })).toHaveValue("2");
  await expect(card.getByLabel("Mode")).toHaveValue("upper");

  const input = q.locator('.in [aria-label="Text"]');
  await expect(input).toHaveCount(1);
  await expect(q.locator(".wg-input-slot .in [aria-label=Text]")).toBeVisible();
  const wiredField = q.locator(".schema-field").filter({ has: input });
  const center = async (locator) =>
    locator.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return box.y + box.height / 2;
    });
  await expect(wiredField.locator("textarea")).toBeEnabled();
  expect(await center(input)).toBeCloseTo(await center(wiredField), 0);
  const localHeight = await wiredField.evaluate((el) => el.offsetHeight);
  await input.hover();
  await q.mouse.down();
  await q.mouse.move(475, 430, { steps: 10 });
  await q.mouse.up();
  await q
    .locator(".pop .entry")
    .filter({ hasText: "Wave Greeting" })
    .getByRole("button")
    .click();
  await expect(wiredField.locator("textarea")).toBeDisabled();
  expect(await wiredField.evaluate((el) => el.offsetHeight)).toBe(localHeight);
  await expect(wiredField.locator("textarea")).toHaveValue("Werft");
  await expect(input).toHaveAttribute("data-connected", "true");
  await button(q, "Queue").click();
  await expect(q.locator(".release pre").first()).toHaveJSProperty(
    "textContent",
    "HELLO WERFT  HELLO WERFT  HELLO WERFT",
  );
  await input.click({ button: "right" });
  await expect(wiredField.locator("textarea")).toBeEnabled();
  await expect(
    q
      .locator(".wg-card")
      .filter({ hasText: "Repeat Text" })
      .locator("textarea"),
  ).toHaveValue("Werft");

  await button(q, "New workflow").click();
  await button(q, "Node library").click();
  await button(q, "New PHP node").click();
  await q.getByLabel("Node name").fill("Make Upper");
  await q.getByLabel("Starting point").selectOption("transform");
  await button(q, "Open editor").click();
  await button(q, "Save source").click();
  await button(q, "Add to workflow").click();
  await input.hover();
  await q.mouse.down();
  await q.mouse.move(475, 430, { steps: 10 });
  await q.mouse.up();
  await q
    .locator(".pop .entry")
    .filter({ hasText: "Wave Greeting" })
    .getByRole("button")
    .click();
  await expose(q, ["answer"]);
  await button(q, "Queue").click();
  await expect(q.locator(".release pre").first()).toHaveText("HELLO WERFT");

  const graph = {
    format: 1,
    definitions: [],
    root: {
      nodes: [
        {
          id: "source",
          type: "text_v1",
          values: { text: "Private note" },
          position: { x: 0, y: 0 },
        },
        {
          id: "save",
          type: "save_text_v1",
          values: {},
          position: { x: 500, y: 0 },
        },
      ],
      cables: [
        {
          from: { node: "source", port: "result" },
          to: { node: "save", port: "text" },
        },
      ],
    },
  };
  await q.locator("input[type=file]").setInputFiles({
    name: "Letters.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(graph)),
  });
  await expect(q.locator("input[aria-label=Filename]")).toBeVisible();
  await q.getByLabel("Filename", { exact: true }).fill("letters/update.txt");
  await q
    .locator(".wg-card")
    .getByLabel("Workflow", { exact: true })
    .selectOption("sidecar");
  await expect(q.locator("footer")).toContainText("Fixed filename");
  await button(q, "Queue").click();
  await expect(q.locator(".monitor .saved-file")).toContainText("update.txt");
  await expect(q.locator("footer")).toContainText(
    "Will overwrite letters/update.txt",
  );
  const download = q.waitForEvent("download");
  await q.locator(".wg-card .saved-file a").click();
  expect(readFileSync(await (await download).path(), "utf8")).toBe(
    "Private note",
  );
  await button(q, "Saved files").click();
  await expect(q.locator(".result-files")).toContainText("letters/update.txt");
  await button(q, "Open workflow").click();
  await expect(q.getByRole("tab", { selected: true })).toContainText(
    "Letters 2",
  );
  await expect(q.getByLabel("Filename", { exact: true })).toHaveValue(
    "letters/update.txt",
  );
  await expect(
    q.locator(".wg-card").getByLabel("Workflow", { exact: true }),
  ).toHaveValue("sidecar");

  if (
    execFileSync("php", ["-r", 'echo (int) extension_loaded("gd");'], {
      encoding: "utf8",
    }) === "1"
  ) {
    writeFileSync(
      join(env.WERFT_NODE_DIRECTORY, "Colour.php"),
      String.raw`<?php
declare(strict_types=1);
namespace Werft\Nodes;
use Werft\Graph;

final class Colour implements Graph\NodeInterface
{
    public static function getSchema(): Graph\NodeSchema
    {
        return Graph\NodeSchema::create('colour', outputs: [new Graph\Output('image', \GdImage::class)]);
    }

    public function execute(Graph\ExecutionContextInterface $context): array
    {
        return ['image' => imagecreatetruecolor(2, 2)];
    }
}
`,
    );
    await expect(q.locator("footer")).toContainText("Draft on server");
    await q.reload();
    await expect(q.getByRole("tab", { selected: true })).toContainText(
      "Letters 2",
    );
    const picture = structuredClone(graph);
    picture.root.nodes[0].type = "colour_v1";
    picture.root.nodes[0].values = {};
    picture.root.nodes[1].type = "save_png_v1";
    picture.root.nodes[1].values = {
      filename: "poster.png",
      workflow: "embedded",
    };
    picture.root.cables[0].from.port = "image";
    picture.root.cables[0].to.port = "image";
    await q.locator("input[type=file]").setInputFiles({
      name: "Poster.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(picture)),
    });
    await expect(q.getByLabel("Filename", { exact: true })).toHaveValue(
      "poster.png",
    );
    await button(q, "Queue").click();
    await expect(q.locator(".monitor .saved-file")).toContainText("poster.png");
    const downloaded = q.waitForEvent("download");
    await q.locator(".wg-card .saved-file a").click();
    const bytes = readFileSync(await (await downloaded).path());
    await q.locator("input[type=file]").setInputFiles({
      name: "poster.png",
      mimeType: "image/png",
      buffer: bytes,
    });
    await expect(q.getByRole("tab", { selected: true })).toContainText(
      "poster 2",
    );
  }

  async function importGraph(name, nodes, cables) {
    await q.locator("input[type=file]").setInputFiles({
      name: name + ".json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({ format: 1, definitions: [], root: { nodes, cables } }),
      ),
    });
    await expect(q.getByRole("tab", { selected: true })).toContainText(name);
  }
  const block = (id, type, x, y, values = {}) => ({
    id,
    type: type + "_v1",
    values,
    position: { x, y },
  });
  const wire = (source, output, target, input) => ({
    from: { node: source, port: output },
    to: { node: target, port: input },
  });
  await importGraph(
    "Query",
    [
      {
        ...block("db", "database_query", 0, 0, {
          sql: "SELECT :name AS name",
          bindings: JSON.stringify({ name: "Studio " + "x".repeat(150) }),
        }),
        size: { width: 340, height: 450 },
      },
      block("extract", "json_extract", 390, 0, { pointer: "/0/name" }),
      block("out", "output_text", 780, 0),
    ],
    [
      {
        ...wire("db", "rows", "extract", "document"),
        waypoints: [{ x: 365, y: 25 }],
      },
      wire("extract", "text", "out", "text"),
    ],
  );
  const database = q.locator(".wg-card").filter({ hasText: "Database Query" });
  await expect(database).toContainText("Scratch (SQLite)");
  await expect(database).toHaveCSS("width", "340px");
  await expect(q.locator(".wg-waypoint")).toHaveCount(1);
  await database.locator(".wg-header").dblclick();
  await expect(q.locator(".inspector")).toContainText("Database Query");
  await button(q, "Queue").click();
  await expect(q.locator(".monitor .release pre")).toHaveText(
    "Studio " + "x".repeat(150),
  );
  await expect(q.locator(".inspector")).toBeVisible();
  await button(q, "Close inspector").click();
  await importGraph("Prompt", [block("ai", "ai_request", 0, 0)], []);
  const ai = q.locator(".wg-card").filter({ hasText: "AI Request" });
  await expect(ai).toContainText("OpenAI");
  await expect(ai.locator("textarea").last()).toHaveAttribute(
    "maxlength",
    "65536",
  );

  await importGraph(
    "Query error",
    [
      {
        ...block("db", "database_query", 0, 0, { sql: "SELECT 1; SELECT 2" }),
        onError: true,
      },
      block("details", "error_details", 390, 0),
      block("out", "output_text", 780, 0),
    ],
    [
      wire("db", "onError", "details", "error"),
      wire("details", "message", "out", "text"),
    ],
  );
  await button(q, "Queue").click();
  await expect(q.locator(".monitor .release pre")).toHaveText(
    "Run exactly one SQL statement per node.",
  );
  writeFileSync(
    join(env.WERFT_NODE_DIRECTORY, "Swatch.php"),
    String.raw`<?php
declare(strict_types=1);
namespace Werft\Nodes;
use Werft\Graph;
final class Swatch implements Graph\NodeInterface
{
 public static function getSchema(): Graph\NodeSchema
 {
  return Graph\NodeSchema::create('swatch',controls:[
    new Graph\UI\Slider('scale',90,110,1,100,'Text size %'),
    new Graph\UI\ColorInput('accent','#123456','Accent',true),
    new Graph\UI\LineInput('caption','','Long label for one short line',true),
  ],outputs:[new Graph\Output('document','string')]);
 }
 public function execute(Graph\ExecutionContextInterface $context):array
 {
  return ['document'=>$context->getString('accent')];
 }
}
`,
  );
  await expect(q.locator("footer")).toContainText("Draft on server");
  await q.reload();
  await importGraph(
    "Colors",
    [block("s", "swatch", 0, 0), block("o", "output_text", 410, 0)],
    [wire("s", "document", "o", "text")],
  );
  const swatch = q.locator(".wg-card").filter({ hasText: "Swatch" });
  for (const selector of [
    ".schema-slider",
    ".wg-field.line",
    ".wg-field.color",
  ]) {
    await expect(swatch.locator(selector)).toHaveCSS("height", "26px");
  }
  const hex = swatch.getByRole("textbox", { name: "Accent", exact: true });
  await hex.fill("#f0a");
  await expect(hex).toHaveAttribute("aria-invalid", "true");
  await hex.fill("#c0ffee");
  await expect(hex).toHaveValue("#C0FFEE");
  await expect(swatch.getByLabel("Pick Accent")).toHaveValue("#c0ffee");
  await swatch.getByLabel("Pick Accent").fill("#102030");
  await expect(hex).toHaveValue("#102030");
  const documentLabel = swatch.locator(".wg-port.out span");
  expect(
    await documentLabel.evaluate((e) => e.scrollWidth <= e.clientWidth),
  ).toBe(true);
  await button(q, "Queue").click();
  await expect(q.locator(".monitor .release pre")).toHaveText("#102030");
  const pdf = samplePdf();
  writeFileSync(
    join(env.WERFT_NODE_DIRECTORY, "PdfFixture.php"),
    String.raw`<?php
declare(strict_types=1);
namespace Werft\Nodes;
use Werft\Graph;
final class PdfFixture implements Graph\NodeInterface
{
 public static function getSchema(): Graph\NodeSchema {
    return Graph\NodeSchema::create('pdf_fixture', outputs:[Graph\PdfDocument::output()]);
 }
 public function execute(Graph\ExecutionContextInterface $context):array {
    return ['pdf'=>new Graph\PdfDocument(base64_decode('${pdf.toString("base64")}'))];
 }
}
`,
  );
  await expect(q.locator("footer")).toContainText("Draft on server");
  await q.reload();
  await importGraph(
    "Proof",
    [
      block("doc", "pdf_fixture", 0, 0),
      block("review", "preview_pdf", 350, 0),
      block("save", "save_pdf", 850, 0, {
        filename: "proof.pdf",
        workflow: "sidecar",
      }),
    ],
    [
      wire("doc", "pdf", "review", "document"),
      wire("review", "pdf", "save", "pdf"),
    ],
  );
  const results = async () => {
    const res = await q.request.get(origin + "/werft/results");
    expect(res.ok()).toBe(true);
    return (await res.json()).items;
  };
  const previousResults = await results();
  const proof = q.locator(".pdf-preview");
  await expect(proof).toContainText("Queue to preview");
  await button(q, "Queue").click();
  const monitor = q.locator(".monitor");
  await expect(monitor).toContainText("Review the PDF");
  const color = async () =>
    proof
      .locator("canvas")
      .evaluate((el) =>
        Array.from(el.getContext("2d").getImageData(10, 10, 1, 1).data),
      );
  await expect(proof).toContainText("1 / 2");
  await expect.poll(color).toEqual([255, 0, 0, 255]);
  await button(q, "Next PDF page").click();
  await expect(proof).toContainText("2 / 2");
  await expect.poll(color).toEqual([0, 0, 255, 255]);
  const width = () => proof.locator("canvas").evaluate((e) => e.clientWidth);
  const initial = await width();
  await button(q, "Zoom in PDF").click();
  await expect.poll(width).toBeGreaterThan(initial);
  await button(q, "Cancel run").click();
  await expect(monitor).toContainText("cancelled");
  expect(await results()).toEqual(previousResults);
  await button(q, "Queue").click();
  await expect(monitor).toContainText("Review the PDF");
  await expect(proof).toContainText("1 / 2");
  await expect(monitor.locator(".saved-file")).toHaveCount(0);
  await button(q, "Continue").first().click();
  const pdfDownload = monitor.locator(".saved-file a");
  await expect(pdfDownload).toHaveText("proof.pdf");
  const stored = await q.request.get(
    await pdfDownload.getAttribute("href").then((h) => new URL(h, origin).href),
  );
  expect(await stored.body()).toEqual(pdf);
  const raise = block("raise", "raise_error", 0, 0, { message: "Test fault" });
  await importGraph("Failure", [raise], []);
  const fault = q.locator(".wg-card").filter({ hasText: "Raise Error" });
  await fault.click({ button: "right", position: { x: 45, y: 15 } });
  await button(q, "Show onError").click();
  await expect(fault).toContainText("onError");
  await q.getByLabel("Break on exception").selectOption("unhandled");
  await button(q, "Queue").click();
  await expect(q.locator(".monitor")).toContainText("Unhandled");
  await button(q, "Continue").first().click();
  await expect(q.locator(".monitor")).toContainText("failed");
  await importGraph(
    "Recovery",
    [
      { ...raise, onError: true },
      block("details", "error_details", 370, 0),
      block("report", "output_text", 750, 0),
    ],
    [
      wire("raise", "onError", "details", "error"),
      wire("details", "message", "report", "text"),
    ],
  );
  await q.getByLabel("Break on exception").selectOption("all");
  await button(q, "Queue").click();
  await expect(q.locator(".monitor")).toContainText("RuntimeException");
  await expect(q.locator(".monitor")).toContainText("onError");
  await button(q, "Continue").first().click();
  await expect(q.locator(".monitor")).toContainText("completed with errors");
  await expect(q.locator(".monitor .release pre")).toHaveText("Test fault");
  await q.getByLabel("Break on exception").selectOption("never");

  await importGraph(
    "Branches",
    [
      block("text", "text", -360, 0, { text: "North" }),
      block("if", "if_else", 0, 0),
      block("upper", "case", 350, 0),
      block("lower", "case", 350, 240, { uppercase: false }),
      block("merge", "merge", 700, 90),
      block("out", "output_text", 1040, 90),
    ],
    [
      wire("text", "result", "if", "value"),
      wire("if", "true", "upper", "text"),
      wire("if", "false", "lower", "text"),
      wire("upper", "result", "merge", "a"),
      wire("lower", "result", "merge", "b"),
      wire("merge", "result", "out", "text"),
    ],
  );
  const decision = q.locator(".wg-card").filter({ hasText: "If / Else" });
  await expect(decision.getByLabel("Socket type")).toContainText(
    "Auto · string",
  );
  await button(q, "Queue").click();
  await expect(q.locator(".monitor .release pre")).toHaveText("NORTH");
  await expect(q.locator(".wg-card [data-outcome=skipped]")).toHaveCount(1);
  await q
    .getByRole("button", { name: /Edit inputs/ })
    .first()
    .click();
  await button(q, "Add input").click();
  await expect(q.getByLabel("Remove row 1")).toBeDisabled();
  await q.getByLabel("Remove row 3").click();
  await q.getByLabel("Move up 2").click();
  await q.getByLabel("Label 1").fill("Lowercase");
  await button(q, "Apply").click();
  await expect(
    q.locator(".wg-card").filter({ hasText: "Merge" }),
  ).toContainText("Lowercase");
  await decision.getByRole("switch").click();
  await button(q, "Queue").click();
  await expect(q.locator(".monitor .release pre")).toHaveText("north");
  await importGraph(
    "Choices",
    [
      block("key", "map", 0, 0),
      block("switch", "switch", 340, 0),
      block("out", "output_text", 700, 0),
    ],
    [
      wire("key", "result", "switch", "value"),
      wire("switch", "case_a", "out", "text"),
    ],
  );
  await q.getByRole("button", { name: /Edit cases/ }).click();
  await button(q, "Add case").click();
  await q.getByLabel("Label 1").fill("New label");
  await q.getByLabel("Match 3").fill("a");
  await button(q, "Apply").click();
  await expect(q.locator("dialog")).toContainText("unique matches");
  await q.getByLabel("Match 3").fill("third");
  await button(q, "Apply").click();
  await expect(
    q.locator(".wg-card").filter({ hasText: "Switch" }),
  ).toContainText("New label");
  await q.getByRole("button", { name: /Edit mapping/ }).click();
  await q.getByLabel("Value 1").fill("Mapped");
  await button(q, "Apply").click();
  await button(q, "Queue").click();
  await expect(q.locator(".monitor .release pre")).toHaveText("Mapped");

  await button(q, "New workflow").click();
  await button(q, "Add node").click();
  await q.getByLabel("Search nodes").fill("For Each");
  await q.getByLabel("Search nodes").press("Enter");
  await expect(q.locator(".wg-card")).toHaveCount(1);
  const send = q.locator('.out [aria-label="Send"]');
  const back = q.locator('.in [aria-label="Return"]');
  const bottom = q.locator(".wg-bottom-ports .react-flow__handle");
  await expect(bottom).toHaveCount(4);
  expect(
    await bottom.evaluateAll((ports) =>
      ports.map((p) => p.getAttribute("aria-label")),
    ),
  ).toEqual(["Send", "Index", "Count", "Return"]);
  for (const handle of await bottom.all())
    await expect(handle).toHaveClass(/react-flow__handle-bottom/);
  await expect(q.getByLabel("Collection", { exact: true })).toHaveClass(
    /react-flow__handle-left/,
  );
  await expect(q.getByLabel("Results", { exact: true })).toHaveClass(
    /react-flow__handle-right/,
  );
  await send.dragTo(back);
  await expect(q.locator(".react-flow__edge")).toHaveCount(1);
  await expect
    .poll(
      async () =>
        (await q.locator(".react-flow__edge-path").boundingBox())?.height,
    )
    .toBeGreaterThan(20);
  const header = (text) => q.locator(".wg-header").filter({ hasText: text });
  const collapse = async () => {
    await header("For Each").click({
      button: "right",
      position: { x: 50, y: 15 },
    });
    await button(q, "Collapse loop into composition").click();
    await q.getByLabel("Composition name").fill("Process rows");
    await button(q, "Create").click();
    await expect(header("Process rows")).toBeVisible();
  };
  await collapse();
  await expect(q.locator(".wg-card")).toHaveCount(1);
  await expect(q.locator(".wg-card")).toContainText("Collection");
  await expect(q.locator(".wg-card")).toContainText("Results");
  await importGraph(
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
      await button(q, "Trace execution").click();
      await button(q, "Pause after JSON Extract").click();
    }
    await button(q, "Queue").click();
    if (pause) {
      for (const row of ["1 / 2", "2 / 2"]) {
        await expect(q.locator(".monitor")).toContainText(row);
        await expect(header("For Each")).toContainText(row);
        await expect(
          q.getByLabel("Inspect iteration").locator("option:checked"),
        ).toContainText(row);
        await button(q, "Continue").click();
      }
    }
    await expect(q.locator(".monitor .release pre")).toHaveText(
      '["North","Sea"]',
    );
    await expect(q.locator(".monitor")).toContainText("completed · 5/5");
    if (pause) {
      await button(q, "Remove breakpoint JSON Extract").click();
      await button(q, "Trace execution").click();
    }
    await button(q, "Close panel").click();
    await button(q, "Fit graph").click();
  };
  await button(q, "Fit graph").click();
  await checkRows(true);
  await collapse();
  await expect(q.locator(".wg-card")).toHaveCount(4);
  await checkRows();
  await header("Process rows").click({
    button: "right",
    position: { x: 42, y: 12 },
  });
  await button(q, "Expand loop").click();
  await expect(q.locator(".wg-card")).toHaveCount(5);
  await checkRows();
  await importGraph(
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
  await button(q, "Auto arrange").click();
  await button(q, "Apply layout").click();
  await button(q, "Trace execution").click();
  await button(q, "Queue").click();
  await expect(q.locator(".monitor .release pre")).toHaveText("[1,2,3]");
  const nested = q.getByLabel("Inspect iteration");
  await expect(nested.locator("option")).toHaveCount(6);
  await nested.selectOption({ index: 1 });
  await expect(nested.locator("option:checked")).toContainText(
    "1 / 3 → For Each · 1 / 2",
  );
  await button(q, "Trace execution").click();

  await q
    .locator("input[type=file]")
    .setInputFiles(resolve("examples/Select-SQLite.json"));
  await expect(q.getByRole("tab", { selected: true })).toContainText(
    "Select-SQLite",
  );
  const selectCard = q
    .locator(".wg-card")
    .filter({ has: q.getByText("Select", { exact: true }) });
  await expect(selectCard.getByLabel("Socket type")).toContainText(
    "Auto · string",
  );
  await expect(selectCard.getByRole("switch")).toBeDisabled();
  await button(q, "Trace execution").click();
  await button(q, "Queue").click();
  await expect(q.locator(".monitor .release pre")).toHaveText(
    '["North","Sand"]',
  );
  const iterations = q.getByLabel("Inspect iteration");
  await expect(iterations.locator("option")).toHaveCount(2);
  const cable = q.locator(".wg-segment title").filter({ hasText: "Sand" });
  await expect(cable.first()).toBeAttached();
  await iterations.selectOption({ index: 0 });
  await expect(
    q.locator(".wg-segment title").filter({ hasText: "North" }).first(),
  ).toBeAttached();
  await expect(selectCard.locator("[data-inspected=executed]")).toContainText(
    "ms",
  );
  await q
    .locator('.react-flow__node[data-id="match"] textarea')
    .fill("Changed");
  await expect(q.locator(".wg-segment title")).toHaveCount(0);
  await q
    .locator("input[type=file]")
    .setInputFiles(resolve("examples/Trace-SQLite.json"));
  await expect(q.getByRole("tab", { selected: true })).toContainText(
    "Trace-SQLite",
  );
  await button(q, "Auto arrange").click();
  await button(q, "Apply layout").click();
  await button(q, "Fit graph").click();
  await button(q, "Queue").click();
  await expect(q.locator(".monitor .release pre")).toHaveText(
    '["South","Sand"]',
  );
  const state = (id) =>
    q.locator('.react-flow__node[data-id="' + id + '"] .breakpoint');
  await expect(q.locator(".monitor .outcome")).toContainText("Use South");
  await expect(state("south")).toHaveAttribute("data-inspected", "skipped");
  await expect(state("sand")).toHaveAttribute("data-inspected", "executed");
  await expect(
    q.locator(".wg-segment title").filter({ hasText: "Inactive" }).first(),
  ).toBeAttached();
  await iterations.selectOption({ index: 0 });
  await expect(state("south")).toHaveAttribute("data-inspected", "executed");
  await expect(q.locator(".monitor .outcome")).toContainText("Use Sand");
  await expect(state("sand")).toHaveAttribute("data-inspected", "skipped");
  await expect(
    q.locator(".wg-segment title").filter({ hasText: "South" }).first(),
  ).toBeAttached();
});
