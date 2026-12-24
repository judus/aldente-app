import { graphEngine } from "@werft/graph-model";
import { StudioClient } from "./StudioClient.js";
function studioClient() {
  const base = document.getElementById("root")?.dataset.werft;
  if (!base) throw Error("Missing Studio host");
  return StudioClient.connect(
    base,
    document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
      ?.content ?? "",
  );
}
const laravel = import.meta.env.MODE === "laravel";
export const server = laravel ? await studioClient() : undefined;
export const demo = laravel ? undefined : await import("../poster/index.js");
export const editor = document
  .getElementById("root")
  ?.hasAttribute("data-source-editor")
  ? server
  : undefined;
export function sourceName(type: string) {
  return server?.catalog[type]?.source;
}
const nodes = server?.catalog ?? demo?.catalog;
if (!nodes) throw Error("Missing Studio host");
export const { catalog, describe, parse } = graphEngine(nodes);
