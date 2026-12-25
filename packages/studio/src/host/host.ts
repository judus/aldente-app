import { browserHost } from "../mount.js";
import { graphEngine } from "@maduser/aldente-app/graph";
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
export const demo = browserHost;
export const server = demo ? undefined : await studioClient();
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
export const { catalog, describe, parse, check } = graphEngine(
  nodes,
  "editing",
);
