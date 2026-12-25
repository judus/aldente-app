import { loopLink } from "@maduser/aldente-app/graph";
import type { CaptureEntry, RunDetail } from "../host/apiSchemas.js";
import type { Cable } from "@maduser/aldente-app/editor";

export function traceView(data: RunDetail["capture"], selected: string) {
  const paths = new Map<string, CaptureEntry["path"]>();
  for (const e of data?.entries ?? [])
    if (e.path.length) paths.set(JSON.stringify(e.path), e.path);
  const key = paths.has(selected) ? selected : ([...paths.keys()].at(-1) ?? "");
  const path = paths.get(key) ?? [];
  const nodes = new Map<string, CaptureEntry>();
  for (const e of data?.entries ?? []) {
    if (
      e.path.every(
        (step, i) =>
          step.loop === path[i]?.loop && step.index === path[i]?.index,
      )
    )
      nodes.set(e.node, e);
  }
  return { nodes, key, paths };
}
export function cableInspection(
  nodes: Map<string, CaptureEntry>,
  address: (id: string) => string,
  loops: ReadonlySet<string>,
  c: Cable,
  type: string,
) {
  if (!nodes.size) return;
  const src = nodes.get(address(c.from.node)),
    dst = nodes.get(address(c.to.node));
  // Loop completion is outside the per-item send frame. A consumer observes the list.
  const value = src?.outputs[c.from.port] ?? dst?.inputs[c.to.port];
  const inactive =
    src?.state === "skipped" ||
    (src?.state === "executed" && !loopLink(c, loops).completion) ||
    (src?.state === "routed" && c.from.port !== "onError");
  const state =
    value !== undefined
      ? ("active" as const)
      : inactive
        ? ("inactive" as const)
        : ("unknown" as const);
  return {
    state,
    label:
      type +
      " · " +
      (value !== undefined
        ? JSON.stringify(value)
        : inactive
          ? "Inactive"
          : "Unavailable"),
  };
}
