import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { button, block, wire, importGraph } from "./graph.mjs";

export async function checkCustomControls(page, env) {
  writeFileSync(
    join(env.ALDENTE_NODE_DIRECTORY, "Swatch.php"),
    String.raw`<?php
declare(strict_types=1);
namespace Maduser\Aldente\Nodes;
use Maduser\Aldente\UI;
use Maduser\Aldente\Graph;
final class Swatch implements Graph\NodeInterface
{
 public static function getSchema(): Graph\NodeSchema
 {
  return Graph\NodeSchema::create('swatch',controls:[
    new UI\Slider('scale',90,110,1,100,'Text size %'),
    new UI\ColorInput('accent','#123456','Accent',true),
    new UI\LineInput('caption','','Long label for one short line',true),
  ],outputs:[new Graph\Output('document','string')]);
 }
 public function execute(Graph\ExecutionContextInterface $context):array
 {
  return ['document'=>$context->getString('accent')];
 }
}
`,
  );
  await expect(page.locator("footer")).toContainText("Draft on server");
  await page.reload();
  await importGraph(
    page,
    "Colors",
    [block("s", "swatch", 0, 0), block("o", "output_text", 410, 0)],
    [wire("s", "document", "o", "text")],
  );
  const swatch = page.locator(".aldente-card").filter({ hasText: "Swatch" });
  for (const selector of [
    ".schema-slider",
    ".aldente-field.line",
    ".aldente-field.color",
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
  const documentLabel = swatch.locator(".aldente-port.out span");
  expect(
    await documentLabel.evaluate((e) => e.scrollWidth <= e.clientWidth),
  ).toBe(true);
  await button(page, "Queue").click();
  await expect(page.locator(".monitor .release pre")).toHaveText("#102030");
}
