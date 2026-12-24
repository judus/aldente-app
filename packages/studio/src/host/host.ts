import { graphEngine } from "@maduser/aldente/graph";
import { StudioClient } from "./StudioClient.js";
function studioClient() {
  const base = document.getElementById("root")?.dataset.aldente;
  if (!base) throw Error("Missing Studio host");
  return StudioClient.connect(
    base,
    document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
      ?.content ?? "",
  );
}
const connected = import.meta.env.MODE !== "poster";
export const server = connected ? await studioClient() : undefined;
export const demo = connected ? undefined : await import("../browser/index.js");
export const editor =
  demo?.nodes ??
  (document.getElementById("root")?.hasAttribute("data-source-editor")
    ? server
    : undefined);
export function sourceName(type: string) {
  return demo?.nodes.sourceName(type) ?? server?.catalog[type]?.source;
}
const nodes = server?.catalog ?? demo?.catalog;
if (!nodes) throw Error("Missing Studio host");
export const { catalog, describe, parse, check } = graphEngine(nodes);
