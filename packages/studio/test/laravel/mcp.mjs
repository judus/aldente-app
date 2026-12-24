import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect } from "@playwright/test";

export async function checkMcp(page, { cwd, dir, env, origin }) {
  const endpoint = origin + "/aldente/mcp";
  const data = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
  const headers = { Accept: "application/json" };
  const session = await page.request.post(endpoint, { data, headers });
  expect(session.status()).toBe(401);
  const command = (...flags) =>
    execFileSync("php", ["artisan", "aldente:mcp-key", "test", ...flags], {
      env,
      cwd,
    });
  const path = join(dir, "storage", "mcp", "test.token");
  const request = (token, extra = {}) =>
    page.request.post(endpoint, {
      data,
      headers: { ...headers, Authorization: "Bearer " + token, ...extra },
    });
  command();
  expect(statSync(path).mode & 0o777).toBe(0o600);
  const read = readFileSync(path, "utf8");
  const restricted = await request(read);
  expect(restricted.status()).toBe(200);
  const readable = (await restricted.json()).result.tools.map((t) => t.name);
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
    page.request.post(endpoint, {
      headers: { ...headers, Authorization: "Bearer " + token },
      data: {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 2,
        params: { name, arguments: args },
      },
    });
  const workflows = await call(read, "list_workflows", { offset: 0 });
  expect((await workflows.json()).result.structuredContent.items).toEqual([]);
  expect(
    (await request(read, { "X-Forwarded-For": "127.0.0.1" })).status(),
  ).toBe(403);
  command("--revoke");
  expect((await request(read)).status()).toBe(401);
  command("--write", "--run", "--source");
  const developer = readFileSync(path, "utf8");
  const permitted = (await (await request(developer)).json()).result.tools.map(
    (t) => t.name,
  );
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
}
