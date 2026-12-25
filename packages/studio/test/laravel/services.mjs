import { expect } from "@playwright/test";
import { button, block, wire, importGraph } from "./graph.mjs";

export async function checkServiceNodes(page) {
  await importGraph(
    page,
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
  const database = page
    .locator(".aldente-card")
    .filter({ hasText: "Database Query" });
  await expect(database).toContainText("Scratch (SQLite)");
  await expect(database).toHaveCSS("width", "340px");
  await expect(page.locator(".aldente-waypoint")).toHaveCount(1);
  await database.locator(".aldente-header").dblclick();
  await expect(page.locator(".inspector")).toContainText("Database Query");
  // Optional runtime details are plain text, even when they contain markup.
  const routePattern = "**/runs/*";
  const enrich = async (route) => {
    const response = await route.fetch();
    const run = await response.json();
    const entry = run.capture?.entries.find((row) => row.node === "db");
    if (entry)
      entry.details = [{ title: "Tool calls", body: "<b>read only</b>" }];
    await route.fulfill({ response, json: run });
  };
  await page.route(routePattern, enrich);
  await button(page, "Trace execution").click();
  await button(page, "Queue").click();
  await expect(page.locator(".monitor .release pre")).toHaveText(
    "Studio " + "x".repeat(150),
  );
  await button(page, "Inspect run · Database Query").click();
  const dialog = page.getByRole("dialog", { name: "Run · Database Query" });
  await expect(dialog).toContainText("<b>read only</b>");
  await button(dialog, "Close").click();
  await page.unroute(routePattern, enrich);
  await button(page, "Trace execution").click();
  await expect(page.locator(".inspector")).toBeVisible();
  await button(page, "Close inspector").click();
  await importGraph(page, "Prompt", [block("ai", "ai_request", 0, 0)], []);
  const ai = page.locator(".aldente-card").filter({ hasText: "AI Request" });
  await expect(ai).toContainText("OpenAI");
  await expect(ai.locator("textarea").last()).toHaveAttribute(
    "maxlength",
    "65536",
  );

  await importGraph(
    page,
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
  await button(page, "Queue").click();
  await expect(page.locator(".monitor .release pre")).toHaveText(
    "Run exactly one SQL statement per node.",
  );
}
