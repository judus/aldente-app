import type { Release } from "./compositionLibrary.js";
import { type Project } from "@werft/poster-engine";
import { uid } from "./document.js";

export type Workflow = {
  id: string;
  name: string;
  modified: number;
  saved: Project | null;
  doc: Project;
  favorite: boolean;
};
export type Workspace = {
  releases: Release[];
  files: Workflow[];
  open: string[];
  active: string;
};
export const message = (e: unknown) =>
  e instanceof Error ? e.message : String(e);
export const dirty = (file: Workflow) => file.doc !== file.saved;
export function fileById(space: Workspace, id: string) {
  const f = space.files.find((w) => w.id === id);
  if (!f) throw Error("Workflow not found");
  return f;
}
export function cleanName(name: string) {
  const trimmed = name.trim();
  if (
    !trimmed ||
    trimmed.length > 80 ||
    /[\\/]/.test(trimmed) ||
    /^[.]+$/.test(trimmed) ||
    Array.from(trimmed).some((c) => c.charCodeAt(0) < 32)
  )
    throw Error("Use a name of up to 80 characters without slashes.");
  return trimmed;
}
function taken(files: Workflow[], name: string, except?: string) {
  return files.some(
    (w) => w.id !== except && w.name.toLowerCase() === name.toLowerCase(),
  );
}
function available(files: Workflow[], name: string, except?: string) {
  const result = cleanName(name);
  if (taken(files, result, except)) throw Error("That name is already in use.");
  return result;
}
export function suggest(files: Workflow[], base: string) {
  const prefix = base.slice(0, 80).trim();
  for (let i = 1; ; i++) {
    const suffix = i === 1 ? "" : " " + i;
    const name = prefix.slice(0, 80 - suffix.length).trim() + suffix;
    if (!taken(files, name)) return name;
  }
}
export function create(name: string, doc: Project, saved: boolean): Workflow {
  return {
    id: uid(),
    name: cleanName(name),
    doc,
    saved: saved ? doc : null,
    modified: Date.now(),
    favorite: false,
  };
}
export function blank(files: Workflow[]) {
  return create(
    suggest(files, "Untitled"),
    { format: 1, root: { nodes: [], cables: [] }, definitions: [] },
    false,
  );
}
export function openFile(space: Workspace, id: string): Workspace {
  fileById(space, id);
  return {
    ...space,
    open: space.open.includes(id) ? space.open : [...space.open, id],
    active: id,
  };
}
export function insert(space: Workspace, file: Workflow) {
  available(space.files, file.name);
  return openFile({ ...space, files: [...space.files, file] }, file.id);
}
export function patch(
  space: Workspace,
  id: string,
  update: Partial<Omit<Workflow, "id">>,
) {
  const file = fileById(space, id);
  const next = { ...file, ...update };
  if (update.name !== undefined)
    next.name = available(space.files, update.name, id);
  return { ...space, files: space.files.map((w) => (w.id === id ? next : w)) };
}
export function save(space: Workspace, id: string, name: string) {
  return patch(space, id, {
    name,
    saved: fileById(space, id).doc,
    modified: Date.now(),
  });
}
export function changeDocument(space: Workspace, id: string, doc: Project) {
  const { saved } = fileById(space, id);
  // Undo can return to a saved value via a different immutable object.
  const current =
    saved && JSON.stringify(saved) === JSON.stringify(doc) ? saved : doc;
  return patch(space, id, { doc: current });
}
export function closeFile(
  space: Workspace,
  id: string,
  remove = false,
): Workspace {
  const file = fileById(space, id);
  const open = space.open.filter((x) => x !== id);
  const files =
    remove || !file.saved
      ? space.files.filter((w) => w.id !== id)
      : space.files.map((w) =>
          w.id === id && w.saved ? { ...w, doc: w.saved } : w,
        );
  const active =
    space.active === id
      ? open[Math.max(0, space.open.indexOf(id) - 1)]
      : space.active;
  if (active) return { ...space, files, open, active };
  const fresh = blank(files);
  return {
    ...space,
    files: [...files, fresh],
    open: [fresh.id],
    active: fresh.id,
  };
}
