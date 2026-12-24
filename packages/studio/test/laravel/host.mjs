import { randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { once } from "node:events";
import { chromium, expect } from "@playwright/test";

export async function startHost(t) {
  const cwd = resolve("../../../aldente-php/workbench");
  const dir = mkdtempSync(join(tmpdir(), "aldente-host-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const origin = "http://127.0.0.1:8021";
  const env = {
    ...process.env,
    APP_ENV: "production",
    OPENAI_API_KEY: "test-only",
    APP_DEBUG: "false",
    APP_KEY: "base64:" + randomBytes(32).toString("base64"),
    APP_URL: origin,
    AUTH_MODEL: "Maduser\\Aldente\\Studio\\User",
    DB_CONNECTION: "sqlite",
    LARAVEL_STORAGE_PATH: join(dir, "storage"),
    ALDENTE_NODE_DIRECTORY: join(dir, "nodes"),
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
  const worker = spawn("php", ["artisan", "aldente:worker"], {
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
    const page = await browser.newPage({
      viewport: { width: 1480, height: 920 },
    });
    page.setDefaultTimeout(5000);
    page.on("pageerror", (err) => {
      throw err;
    });
    page.on("response", (r) => {
      if (r.status() >= 400) console.error(r.status(), r.url());
    });
    await page.goto(origin);
    await page.getByLabel("Email").fill("owner@example.test");
    await page.getByLabel("Password", { exact: true }).fill(password);
    if (setup) await page.getByLabel("Confirm password").fill(password);
    await page
      .getByRole("button", { name: setup ? "Create account" : "Sign in" })
      .click();
    await expect(page.getByRole("tab")).toBeVisible();
    await expect(page).toHaveTitle(/ · AlDente Studio$/);
    return page;
  }
  return { cwd, dir, origin, env, open };
}
