import { test } from "node:test";
import { startHost } from "./test/laravel/host.mjs";
import { checkMcp } from "./test/laravel/mcp.mjs";
import { checkWorkflows } from "./test/laravel/workflows.mjs";
import { checkSourceEditor } from "./test/laravel/source.mjs";
import { checkSavedFiles } from "./test/laravel/results.mjs";
import { checkServiceNodes } from "./test/laravel/services.mjs";
import { checkCustomControls } from "./test/laravel/controls.mjs";
import { checkPdfReview } from "./test/laravel/pdf.mjs";
import { checkRouting } from "./test/laravel/routing.mjs";
import { checkMissingNodes } from "./test/laravel/missing.mjs";
import { checkLoops } from "./test/laravel/loops.mjs";

// One isolated installation, two browser profiles. Later steps exercise the
// workflow, releases and edited PHP files persisted by the earlier steps.
test("standalone Studio uses the Laravel package and survives a new browser profile", async (t) => {
  const host = await startHost(t);
  const owner = await host.open(true);
  await t.test(
    "MCP requires a scoped, revocable bearer token even from a signed-in browser",
    () => checkMcp(owner, host),
  );
  const page = await checkWorkflows(owner, host);
  await checkSourceEditor(page, host.env);
  await checkSavedFiles(page, host.env);
  await checkServiceNodes(page);
  await checkCustomControls(page, host.env);
  await checkPdfReview(page, host);
  await checkRouting(page);
  await checkLoops(page);
  await checkMissingNodes(page);
});
