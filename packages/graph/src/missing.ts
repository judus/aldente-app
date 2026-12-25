import type { Socket, Spec } from "./catalog.js";
import type { Project, Scene } from "./schema.js";

/** Inspect the document, including unplaced definitions checked by the compiler. */
export function missingNodes(
  catalog: Readonly<Record<string, Spec>>,
  doc: Project,
) {
  const definitions = new Set(doc.definitions.map((d) => d.id));
  const missing = new Set<string>();
  const parents = new Map<string, string[]>();
  function scan(scene: Scene, parent?: string) {
    for (const { type } of scene.nodes) {
      if (Object.hasOwn(catalog, type)) continue;
      if (!definitions.has(type)) missing.add(type);
      if (parent) {
        const list = parents.get(type) ?? [];
        list.push(parent);
        parents.set(type, list);
      }
    }
  }
  scan(doc.root);
  for (const d of doc.definitions) scan(d.graph, d.id);
  const affected = new Set(missing);
  for (const type of affected)
    for (const parent of parents.get(type) ?? []) affected.add(parent);
  return { missing, affected };
}

// Reconstruct only this instance's referenced sockets. No invented defaults,
// executable operation or persisted placeholder fields.
export function placeholder(
  type: string,
  id?: string,
  scene?: Scene,
  owner?: Project["interface"],
): Spec {
  const inputs = new Set<string>(),
    outputs = new Set<string>();
  for (const cable of scene?.cables ?? []) {
    if (cable.from.node === id) outputs.add(cable.from.port);
    if (cable.to.node === id) inputs.add(cable.to.port);
  }
  for (const { target } of owner?.inputs ?? [])
    if (target.node === id) inputs.add(target.port);
  for (const { target } of owner?.outputs ?? [])
    if (target.node === id) outputs.add(target.port);
  function socket(id: string): Socket {
    return { id, label: id, signal: "$T", unresolved: true };
  }
  return {
    title: type,
    category: "Missing",
    inputs: Array.from(inputs, socket),
    outputs: Array.from(outputs, socket),
    controls: [],
  };
}
