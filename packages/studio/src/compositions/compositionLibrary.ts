import { z } from "zod";
import { parse } from "../host/host.js";
import {
  definition,
  type Project,
  type Block,
  type Definition,
} from "@maduser/aldente-app/graph";

import type { Workflow } from "../workflows/workflows.js";

const attributes = z.strictObject({
  category: z.string().trim().min(1).max(48),
  description: z.string().trim().max(500),
  source: z.strictObject({
    file: z.uuid(),
    type: z.string().min(1).max(64),
  }),
  published: z.number().int().nonnegative(),
  entry: z.uuid(),
  bundle: z.unknown(),
});
type Snapshot = z.infer<typeof attributes> & { bundle: Project };
export type Release = Snapshot & {
  name: string;
  family: string;
  version: number;
};
export type Publication = {
  family: string;
  name: string;
  category: string;
  description: string;
};

function dependencies(doc: Project, types: string[]) {
  const result = new Set<string>();
  function walk(type: string) {
    const def = doc.definitions.find((d) => d.id === type);
    if (!def || result.has(type)) return;
    result.add(type);
    for (const child of def.graph.nodes) walk(child.type);
  }
  types.forEach(walk);
  return result;
}
export function frozen(doc: Project) {
  return dependencies(
    doc,
    doc.definitions.filter((d) => d.publication).map((d) => d.id),
  );
}

// Allocate definition identities once per copy, preserving repeated references,
// local node IDs, public port IDs and parameter overrides.
function copyTree(doc: Project, type: string, detach: boolean) {
  const all = dependencies(doc, [type]);
  const keep = detach ? new Set<string>() : frozen(doc);
  const copies = new Map<string, Definition>();
  for (const d of doc.definitions) {
    if (!all.has(d.id)) continue;
    const copy = structuredClone(d);
    if (!keep.has(d.id)) {
      copy.id = crypto.randomUUID();
      delete copy.publication;
    }
    copies.set(d.id, copy);
  }
  for (const copy of copies.values())
    for (const child of copy.graph.nodes)
      child.type = copies.get(child.type)?.id ?? child.type;
  const entry = copies.get(type);
  if (!entry) throw Error("Missing composition");
  return { definitions: [...copies.values()], entry };
}

export function decodeRelease(raw: unknown): Release {
  const { bundle: input, ...meta } = attributes.parse(raw);
  const bundle = parse(input);
  const entry = definition(bundle, meta.entry);
  if (
    !entry.publication ||
    bundle.root.nodes.length ||
    bundle.root.annotations?.length ||
    dependencies(bundle, [entry.id]).size !== bundle.definitions.length
  )
    throw Error("Invalid composition snapshot");
  return { ...meta, bundle, name: entry.name, ...entry.publication };
}
export function encodeRelease(r: Release): Snapshot {
  return {
    entry: r.entry,
    bundle: r.bundle,
    source: r.source,
    published: r.published,
    category: r.category,
    description: r.description,
  };
}
export function versions(library: Release[], family: string) {
  return library
    .filter((r) => r.family === family)
    .sort((a, b) => b.version - a.version);
}
// A portable workflow can contain an entry this browser has never published.
export function linkedVersions(
  library: Release[],
  type: string,
  link: Definition["publication"],
) {
  if (!link) return [];
  const history = versions(library, link.family);
  return history.some((r) => r.entry === type && r.version === link.version)
    ? history
    : [];
}
export function availableUpdate(
  library: Release[],
  type: string,
  link: Definition["publication"],
) {
  const head = linkedVersions(library, type, link)[0];
  return head && head.entry !== type ? head : undefined;
}
export function latest(library: Release[]) {
  const heads = new Map<string, Release>();
  for (const r of library)
    if ((heads.get(r.family)?.version ?? 0) < r.version) heads.set(r.family, r);
  return [...heads.values()].sort(
    (a, b) =>
      a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
  );
}
export function restoreLibrary(rows: unknown[]) {
  const releases = rows.map(decodeRelease);
  for (const head of latest(releases)) {
    const history = versions(releases, head.family);
    if (
      history.some(
        (r, i) => r.version !== history.length - i || r.name !== head.name,
      )
    )
      throw Error("Invalid composition version history");
  }
  return releases;
}

export function publish(
  library: Release[],
  file: Workflow,
  type: string,
  input: Publication,
): Release {
  if (frozen(file.doc).has(type))
    throw Error("Make a local copy before publishing.");
  const previous = versions(library, input.family)[0];
  if (input.family && !previous) throw Error("Unknown publication");
  const name = previous?.name ?? input.name.trim();
  if (!name || name.length > 48)
    throw Error("Enter a composition name of up to 48 characters.");
  if (
    !previous &&
    library.some((r) => r.name.toLowerCase() === name.toLowerCase())
  )
    throw Error(
      "That name is in use. Choose the existing composition to publish a version.",
    );
  const { entry, definitions } = copyTree(file.doc, type, false);
  entry.name = name;
  entry.publication = {
    family: previous?.family ?? crypto.randomUUID(),
    version: (previous?.version ?? 0) + 1,
  };
  return decodeRelease({
    category: input.category,
    description: input.description,
    entry: entry.id,
    published: Date.now(),
    source: { file: file.id, type },
    bundle: { format: 1, root: { nodes: [], cables: [] }, definitions },
  });
}

export function ref(r: Release) {
  return "shared:" + r.entry;
}
export function selectedDefinitions(doc: Project, nodes: Block[]) {
  const used = dependencies(
    doc,
    nodes.map((n) => n.type),
  );
  return doc.definitions.filter((d) => used.has(d.id));
}
export function installDefinitions(doc: Project, definitions: Definition[]) {
  for (const item of definitions) {
    const existing = doc.definitions.find((d) => d.id === item.id);
    if (!existing) doc.definitions.push(structuredClone(item));
    else if (JSON.stringify(existing) !== JSON.stringify(item))
      throw Error("Conflicting embedded composition. No changes applied.");
  }
}
export function install(doc: Project, r: Release) {
  installDefinitions(doc, r.bundle.definitions);
  return r.entry;
}
export function localize(doc: Project, node: Block) {
  if (!definition(doc, node.type).publication)
    throw Error("Expected a linked composition");
  const { definitions, entry } = copyTree(doc, node.type, true);
  const locked = frozen(doc);
  const names = new Set(
    doc.definitions
      .filter((d) => !locked.has(d.id))
      .map((d) => d.name.toLowerCase()),
  );
  for (const d of definitions) {
    const base = d.name;
    for (let i = 2; names.has(d.name.toLowerCase()); i++) {
      const suffix = " " + i;
      d.name = base.slice(0, 48 - suffix.length).trimEnd() + suffix;
    }
    names.add(d.name.toLowerCase());
  }
  doc.definitions.push(...definitions);
  node.type = entry.id;
  return entry;
}
export function switchVersion(doc: Project, node: Block, r: Release) {
  const old = definition(doc, node.type);
  if (!old.publication || old.publication.family !== r.family)
    throw Error("Choose another version of this composition.");
  node.type = install(doc, r);
}

// Preserve local definitions even when unused. Retire only unreachable pinned data.
export function prune(doc: Project) {
  const locked = frozen(doc);
  if (!locked.size) return;
  const roots = doc.root.nodes
    .map((n) => n.type)
    .concat(doc.definitions.filter((d) => !locked.has(d.id)).map((d) => d.id));
  const used = dependencies(doc, roots);
  doc.definitions = doc.definitions.filter((d) => used.has(d.id));
}
