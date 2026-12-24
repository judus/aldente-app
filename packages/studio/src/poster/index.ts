import "./poster.css";
import type { Project } from "@maduser/aldente/graph";
import { readResults } from "@aldente-example/poster";
export { catalog, execute } from "@aldente-example/poster";
export { initial } from "./sample.js";
export { Gallery } from "./Gallery.js";
export { body, swatches, tints, inks, widths } from "./cards.js";
export async function run(doc: Project) {
  const res = await fetch("/runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(doc),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok)
    throw Error(
      "Runner returned " + res.status + ". Check the runner and workflow size.",
    );
  const items = readResults(await res.json());
  if (!items.length) throw Error("Add a Print preview node before running.");
  return items;
}
