import type { Spec, Control } from "./catalog.js";
import type { Project, Scene } from "./schema.js";
import { definition, find, loopLink, need } from "./document.js";
import { describeGraph } from "./describe.js";
function unique(list: { id: string }[]) {
  if (new Set(list.map((x) => x.id)).size !== list.length)
    throw Error("Duplicate ID");
}
export const isHexColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[a-fA-F0-9]{6}$/.test(value);
export function accepts(c: Control, v: unknown) {
  switch (c.kind) {
    case "line":
      return (
        typeof v === "string" && !/[\r\n]/.test(v) && v.length <= c.maxLength
      );
    case "color":
      return isHexColor(v);
    case "dropdown":
      return c.options.some((option) => option.value === v);
    case "number":
    case "slider":
    case "knob": {
      if (
        typeof v !== "number" ||
        !Number.isFinite(v) ||
        v < c.min ||
        v > c.max ||
        (c.numeric === "int" && !Number.isSafeInteger(v))
      )
        return false;
      const ticks = (v - c.min) / c.step;
      return Math.abs(ticks - Math.round(ticks)) <= 1e-7;
    }
    case "integer":
      return (
        typeof v === "number" && Number.isInteger(v) && v >= c.min && v <= c.max
      );
    case "toggle":
      return typeof v === "boolean";
    case "menu":
    case "cycle":
      return typeof v === "string" && c.options.includes(v);
    default:
      return typeof v === "string" && v.length <= c.maxLength;
  }
}
export function validateGraph(
  catalog: Readonly<Record<string, Spec>>,
  doc: Project,
  mode: "strict" | "editing",
) {
  unique(doc.definitions);
  const { missing, spec, instance, compatible } = describeGraph(
    catalog,
    doc,
    mode,
  );
  const counts = new Map<string, number>();
  const active = new Set<string>();
  function sizeOf(g: Scene): number {
    unique(g.nodes);
    let count = 0;
    for (const n of g.nodes) {
      if (!Object.hasOwn(catalog, n.type) && !missing.has(n.type)) {
        if (active.has(n.type)) throw Error("Recursive composition");
        active.add(n.type);
        const size =
          counts.get(n.type) ?? sizeOf(definition(doc, n.type).graph);
        counts.set(n.type, size);
        count += size;
        active.delete(n.type);
      }
      if (++count > 500) throw Error("Limit of 500 expanded nodes exceeded");
    }
    return count;
  }
  // Bound expansion before inspecting any per-instance socket types.
  sizeOf(doc.root);
  for (const d of doc.definitions)
    if (!counts.has(d.id)) counts.set(d.id, sizeOf(d.graph));
  function validate(g: Scene) {
    unique([...g.nodes, ...(g.annotations ?? [])]);
    const assigned = new Set<string>();
    for (const a of g.annotations ?? [])
      if (a.kind === "frame")
        for (const id of a.members) {
          find(g, id);
          if (assigned.has(id))
            throw Error("A node can belong to only one frame");
          assigned.add(id);
        }
    const loops = new Set<string>();
    const edges = new Map<string, string[]>();
    function connect(a: string, b: string) {
      const next = edges.get(a) ?? [];
      next.push(b);
      edges.set(a, next);
    }
    for (const n of g.nodes) {
      const s = instance(g, n);
      if (s.inputs.some((p) => p.signal === "$R")) {
        loops.add(n.id);
        connect(n.id, n.id + "#done");
      }
      if (missing.has(n.type)) continue;
      for (const [k, v] of Object.entries(n.values)) {
        if (s.unresolvedParameters?.includes(k)) continue;
        const field = need(
          s.controls.find((c) => c.key === k),
          "Unknown property",
        );
        if (!accepts(field, v)) throw Error("Invalid " + field.label);
      }
    }
    const used = new Set<string>();
    for (const c of g.cables) {
      if (!compatible(g, c)) throw Error("Incompatible or exposed input");
      const key = c.to.node + "." + c.to.port;
      if (used.has(key)) throw Error("Input already connected");
      used.add(key);
      const { from, to } = c;
      const link = loopLink(c, loops);
      connect(
        link.completion ? from.node + "#done" : from.node,
        link.feedback ? to.node + "#done" : to.node,
      );
    }
    // Composition boundaries are opaque to editing, so reject cycles at this level too.
    const seen = new Set<string>(),
      stack = new Set<string>();
    function visit(k: string) {
      if (stack.has(k)) throw Error("Circular connection");
      if (seen.has(k)) return;
      stack.add(k);
      for (const child of edges.get(k) ?? []) visit(child);
      stack.delete(k);
      seen.add(k);
    }
    for (const n of g.nodes) visit(n.id);
  }
  for (const d of doc.definitions) {
    if (Object.hasOwn(catalog, d.id)) throw Error("Reserved node type");
    for (const list of [d.inputs, d.outputs, d.parameters]) {
      unique(list);
      unique(list.map((b) => ({ id: b.target.node + "." + b.target.port })));
    }
    spec(d.id);
    validate(d.graph);
  }
  validate(doc.root);
  if (doc.interface) {
    const { inputs, parameters, outputs } = doc.interface;
    for (const list of [[...inputs, ...parameters], outputs]) {
      unique(list);
      unique(list.map((b) => ({ id: b.target.node + "." + b.target.port })));
      for (const b of list)
        if (!/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(b.id))
          throw Error(
            "Use a public name starting with a letter, followed by letters, digits or underscores.",
          );
    }
    for (const side of ["inputs", "outputs", "parameters"] as const) {
      for (const b of doc.interface[side]) {
        const node = find(doc.root, b.target.node);
        const s = instance(doc.root, node);
        if (
          side === "outputs" &&
          s.outputs.some((p) => p.id === b.target.port && p.errorPort)
        )
          throw Error(
            "Route onError through a handler before publishing a result",
          );
        if (
          side === "inputs" &&
          s.inputs.some((p) => p.id === b.target.port && p.signal === "$R")
        )
          throw Error("Return belongs inside the loop");
        const exists =
          side === "parameters"
            ? missing.has(node.type) ||
              s.unresolvedParameters?.includes(b.target.port) ||
              s.controls.some((c) => c.key === b.target.port)
            : s[side].some((p) => p.id === b.target.port);
        if (!exists)
          throw Error("Remove the workflow binding for " + b.id + " first.");
      }
    }
  }
  return doc;
}
