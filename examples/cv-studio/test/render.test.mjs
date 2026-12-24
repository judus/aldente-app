import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRuntime } from "@maduser/aldente/runtime";
import { cvNodes, cvSignals, cvReview, readYaml } from "../dist/index.js";
import { PDFDocument, PDFName } from "pdf-lib";
const asset = (name) =>
  readFileSync(new URL("../assets/" + name, import.meta.url));
const yaml = asset("mira.yaml").toString();
const runtime = createRuntime(cvNodes(asset), cvSignals);
test("five-page proof, embedded fonts, links, bookmarks, review and recovery", async () => {
  const events = [];
  const doc = cvReview(yaml);
  await runtime.run(doc, (e) => {
    events.push(e);
  });
  assert.deepEqual(
    events.map((x) => x.kind),
    ["preview", "review", "file"],
  );
  const file = events[2];
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  assert.deepEqual(events[0].value, bytes);
  assert.deepEqual(JSON.parse(file.sidecar), { ...doc, runInputs: {} });
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 5);
  assert.equal(pdf.getAuthor(), "Mira Linden");
  assert.ok(pdf.catalog.has(PDFName.of("Outlines")));
  const first = pdf.getPage(0).node;
  assert.ok(first.Annots().size() >= 4);
  assert.ok(first.Resources().has(PDFName.of("Font")));
});
test("custom page and type settings, hidden pages and uninterrupted save", async () => {
  const doc = cvReview(yaml);
  function set(id, values) {
    Object.assign(doc.root.nodes.find((n) => n.id === id).values, values);
  }
  set("contents", {
    earlier: false,
    recent: false,
    professional: false,
    personal: false,
  });
  set("page", { links: false, bookmarks: false, format: "LETTER" });
  set("type", { body: "LiberationSerif", headings: "LiberationSans" });
  set("proof", { pause: false });
  set("render", { title: "Field notes" });
  const events = [];
  await runtime.run(doc, (e) => {
    events.push(e);
  });
  assert.deepEqual(
    events.map((x) => x.kind),
    ["preview", "file"],
  );
  const pdf = await PDFDocument.load(events[0].value);
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(pdf.getTitle(), "Field notes");
  assert.equal(pdf.getPage(0).getWidth(), 612);
  assert.equal(pdf.catalog.has(PDFName.of("Outlines")), false);
  assert.equal(pdf.getPage(0).node.Annots()?.size() ?? 0, 0);
});
test("invalid YAML, unsafe links and overflowing layouts fail before save", async () => {
  assert.throws(() => readYaml("document_type: CV"), /schema 6/);
  assert.throws(
    () => readYaml(yaml.replace("https://mira.example.org", "javascript:bad")),
    /website/,
  );
  const effects = [];
  await assert.rejects(
    runtime.run(cvReview(yaml.replace("Mira Linden", "M".repeat(100))), (e) => {
      effects.push(e);
    }),
    /overflow/,
  );
  assert.equal(effects.length, 0);
});
