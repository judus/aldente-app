import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { button, block, wire, importGraph } from "./graph.mjs";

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

export async function checkPdfReview(page, { env, origin }) {
  const pdf = samplePdf();
  writeFileSync(
    join(env.ALDENTE_NODE_DIRECTORY, "PdfFixture.php"),
    String.raw`<?php
declare(strict_types=1);
namespace Maduser\Aldente\Nodes;
use Maduser\Aldente\Graph;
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
  await expect(page.locator("footer")).toContainText("Draft on server");
  await page.reload();
  await importGraph(
    page,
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
    const res = await page.request.get(origin + "/aldente/results");
    expect(res.ok()).toBe(true);
    return (await res.json()).items;
  };
  const previousResults = await results();
  const proof = page.locator(".pdf-preview");
  await expect(proof).toContainText("Queue to preview");
  await button(page, "Trace execution").click();
  await button(page, "Queue").click();
  const monitor = page.locator(".monitor");
  await expect(monitor).toContainText("Review the PDF");
  const color = async () =>
    proof
      .locator("canvas")
      .evaluate((el) =>
        Array.from(el.getContext("2d").getImageData(10, 10, 1, 1).data),
      );
  await expect(proof).toContainText("1 / 2");
  await expect.poll(color).toEqual([255, 0, 0, 255]);
  await button(page, "Next PDF page").click();
  await expect(proof).toContainText("2 / 2");
  await expect.poll(color).toEqual([0, 0, 255, 255]);
  const width = () => proof.locator("canvas").evaluate((e) => e.clientWidth);
  const initial = await width();
  await button(page, "Zoom in PDF").click();
  await expect.poll(width).toBeGreaterThan(initial);
  const header = page
    .locator(".aldente-header")
    .filter({ hasText: "Preview PDF" });
  await header.hover();
  const box = await header.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 - 30,
    box.y + box.height / 2 + 75,
    { steps: 8 },
  );
  await page.mouse.up();
  await expect
    .poll(async () => (await header.boundingBox()).y)
    .toBeGreaterThan(box.y + 25);
  await button(page, "Collapse Preview PDF").click();
  await expect(proof).toHaveCount(0);
  await expect(monitor).toContainText("after · Preview PDF");
  await expect(monitor).not.toContainText("Canvas trace hidden");
  await expect(monitor).not.toContainText("document · string");
  await expect(monitor).not.toContainText("pdf · string");
  await button(monitor, "Open PDF preview").click();
  const review = page.getByRole("dialog", { name: "Review PDF" });
  await expect(review).toContainText("1 / 2");
  await expect.poll(color).toEqual([255, 0, 0, 255]);
  await button(review, "Next PDF page").click();
  await expect.poll(color).toEqual([0, 0, 255, 255]);
  await button(review, "Close").click();
  await expect(review).toHaveCount(0);
  await expect(monitor).toHaveAttribute("data-state", "paused");
  expect(await results()).toEqual(previousResults);
  await button(page, "Expand Preview PDF").click();
  await button(page, "Trace execution").click();
  await button(page, "Cancel run").click();
  await expect(monitor).toContainText("cancelled");
  expect(await results()).toEqual(previousResults);
  await button(page, "Queue").click();
  await expect(monitor).toContainText("Review the PDF");
  await expect(proof).toContainText("1 / 2");
  await expect(monitor.locator(".saved-file")).toHaveCount(0);
  await button(page, "Continue").first().click();
  const pdfDownload = monitor.locator(".saved-file a");
  await expect(pdfDownload).toHaveText("proof.pdf");
  const stored = await page.request.get(
    await pdfDownload.getAttribute("href").then((h) => new URL(h, origin).href),
  );
  expect(await stored.body()).toEqual(pdf);
}
