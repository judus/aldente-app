import { z } from "zod";
import { parse } from "../host/host.js";
import { cleanName, dirty, type Workflow } from "../workflows/workflows.js";
export const metadata = z.strictObject({
  active: z.uuid(),
  open: z.array(z.uuid()).min(1),
  revision: z.uuid(),
});
export const record = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  modified: z.number().int().nonnegative(),
  favorite: z.boolean(),
  saved: z.unknown(),
  draft: z.unknown(),
});
function decode(input: unknown): Workflow {
  const { saved, draft, ...entry } = record.parse(input);
  const snapshot = saved === null ? null : parse(saved);
  const doc = draft === null ? snapshot : parse(draft);
  if (!doc || cleanName(entry.name) !== entry.name)
    throw Error("Invalid workflow record");
  return { ...entry, saved: snapshot, doc };
}
export function encode({ doc, ...entry }: Workflow) {
  return { ...entry, draft: entry.saved === doc ? null : doc };
}

export function restore(raw: unknown, rows: unknown[]) {
  const { open, active, revision } = metadata.parse(raw);
  const files = rows.map(decode);
  const ids = new Set(files.map((f) => f.id));
  if (
    !open.includes(active) ||
    new Set(open).size !== open.length ||
    open.some((id) => !ids.has(id)) ||
    new Set(files.map((f) => f.name.toLowerCase())).size !== files.length ||
    files.some((f) => dirty(f) && !open.includes(f.id))
  )
    throw Error("Invalid workflow index");
  return { workspace: { open, active, files }, revision };
}
