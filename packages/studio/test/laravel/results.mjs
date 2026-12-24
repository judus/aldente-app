import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { button } from "./graph.mjs";

export async function checkSavedFiles(page, env) {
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
  await page.locator("input[type=file]").setInputFiles({
    name: "Letters.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(graph)),
  });
  await expect(page.locator("input[aria-label=Filename]")).toBeVisible();
  await page.getByLabel("Filename", { exact: true }).fill("letters/update.txt");
  await page
    .locator(".aldente-card")
    .getByLabel("Workflow", { exact: true })
    .selectOption("sidecar");
  await expect(page.locator("footer")).toContainText("Fixed filename");
  await button(page, "Queue").click();
  await expect(page.locator(".monitor .saved-file")).toContainText(
    "update.txt",
  );
  await expect(page.locator("footer")).toContainText(
    "Will overwrite letters/update.txt",
  );
  const download = page.waitForEvent("download");
  await page.locator(".aldente-card .saved-file a").click();
  expect(readFileSync(await (await download).path(), "utf8")).toBe(
    "Private note",
  );
  await button(page, "Saved files").click();
  await expect(page.locator(".result-files")).toContainText(
    "letters/update.txt",
  );
  await button(page, "Open workflow").click();
  await expect(page.getByRole("tab", { selected: true })).toContainText(
    "Letters 2",
  );
  await expect(page.getByLabel("Filename", { exact: true })).toHaveValue(
    "letters/update.txt",
  );
  await expect(
    page.locator(".aldente-card").getByLabel("Workflow", { exact: true }),
  ).toHaveValue("sidecar");

  if (
    execFileSync("php", ["-r", 'echo (int) extension_loaded("gd");'], {
      encoding: "utf8",
    }) === "1"
  ) {
    writeFileSync(
      join(env.ALDENTE_NODE_DIRECTORY, "Colour.php"),
      String.raw`<?php
declare(strict_types=1);
namespace Maduser\Aldente\Nodes;
use Maduser\Aldente\Graph;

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
    await expect(page.locator("footer")).toContainText("Draft on server");
    await page.reload();
    await expect(page.getByRole("tab", { selected: true })).toContainText(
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
    await page.locator("input[type=file]").setInputFiles({
      name: "Poster.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(picture)),
    });
    await expect(page.getByLabel("Filename", { exact: true })).toHaveValue(
      "poster.png",
    );
    await button(page, "Queue").click();
    await expect(page.locator(".monitor .saved-file")).toContainText(
      "poster.png",
    );
    const downloaded = page.waitForEvent("download");
    await page.locator(".aldente-card .saved-file a").click();
    const bytes = readFileSync(await (await downloaded).path());
    await page.locator("input[type=file]").setInputFiles({
      name: "poster.png",
      mimeType: "image/png",
      buffer: bytes,
    });
    await expect(page.getByRole("tab", { selected: true })).toContainText(
      "poster 2",
    );
  }
}
