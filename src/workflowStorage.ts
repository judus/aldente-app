import { restoreLibrary, encodeRelease } from "./compositionLibrary.js";
import { openDB, type IDBPDatabase, type DBSchema } from "idb";
import { z } from "zod";
import { parse } from "@werft/poster-engine";
import { initial } from "./document.js";
import {
  cleanName,
  create,
  dirty,
  type Workspace,
  type Workflow,
} from "./workflows.js";

const metadata = z.strictObject({
  active: z.uuid(),
  open: z.array(z.uuid()).min(1),
  revision: z.uuid(),
});
const record = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  modified: z.number().int().nonnegative(),
  favorite: z.boolean(),
  saved: z.unknown(),
  draft: z.unknown(),
});
interface Database extends DBSchema {
  releases: { key: string; value: ReturnType<typeof encodeRelease> };
  session: { key: string; value: z.infer<typeof metadata> };
  workflows: { key: string; value: z.infer<typeof record> };
}
function decode(input: unknown): Workflow {
  const { saved, draft, ...entry } = record.parse(input);
  const snapshot = saved === null ? null : parse(saved);
  const doc = draft === null ? snapshot : parse(draft);
  if (!doc || cleanName(entry.name) !== entry.name)
    throw Error("Invalid workflow record");
  return { ...entry, saved: snapshot, doc };
}
function encode({ doc, ...entry }: Workflow) {
  return { ...entry, draft: entry.saved === doc ? null : doc };
}

function restore(raw: unknown, rows: unknown[]) {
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

// First database initialization imports the single-document studio's local save.
// The source stays untouched and is never consulted once the database is initialized.
function firstWorkspace() {
  const previous = localStorage.getItem("werft.north-atlantic.1");
  const first = create(
    "North Atlantic",
    previous === null ? initial() : parse(JSON.parse(previous)),
    true,
  );
  return first;
}

export async function openStorage(blocked: () => void) {
  const db = await openDB<Database>("werft.graph.studio", 2, {
    blocked,
    blocking() {
      db.close();
    },
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore("session");
        db.createObjectStore("workflows", { keyPath: "id" });
      }
      db.createObjectStore("releases", { keyPath: "entry" });
    },
  });
  const tx = db.transaction(["session", "workflows", "releases"], "readwrite");
  const [raw, rows, releases] = await Promise.all([
    tx.objectStore("session").get("current"),
    tx.objectStore("workflows").getAll(),
    tx.objectStore("releases").getAll(),
  ]);
  if (raw === undefined) {
    if (rows.length || releases.length) throw Error("Missing workflow index");
    const file = firstWorkspace();
    const first = {
      releases: [],
      files: [file],
      open: [file.id],
      active: file.id,
    };
    const revision = crypto.randomUUID();
    await Promise.all([
      tx.objectStore("workflows").add(encode(file)),
      tx
        .objectStore("session")
        .add({ open: first.open, active: first.active, revision }, "current"),
      tx.done,
    ]);
    return new Storage(db, first, revision);
  }
  await tx.done;
  const { workspace, revision } = restore(raw, rows);
  return new Storage(
    db,
    { ...workspace, releases: restoreLibrary(releases) },
    revision,
  );
}

// One atomic transaction writes the changed files and their open-tab order.
// The revision check prevents another browser window silently replacing this session.
class Storage {
  constructor(
    private db: IDBPDatabase<Database>,
    public current: Workspace,
    private revision: string,
  ) {}
  async write(next: Workspace) {
    const tx = this.db.transaction(
      ["session", "workflows", "releases"],
      "readwrite",
    );
    const session = tx.objectStore("session");
    const files = tx.objectStore("workflows");
    const previous = await session.get("current");
    if (previous?.revision !== this.revision) {
      await tx.done;
      throw Error(
        "Another browser window changed this workspace. Export your edits and reload.",
      );
    }
    const revision = crypto.randomUUID();
    const unchanged = new Set(this.current.files);
    const keep = new Set(next.files.map((f) => f.id));
    await Promise.all([
      ...next.releases
        .slice(this.current.releases.length)
        .map((r) => tx.objectStore("releases").add(encodeRelease(r))),
      ...this.current.files
        .filter((f) => !keep.has(f.id))
        .map((f) => files.delete(f.id)),
      ...next.files
        .filter((f) => !unchanged.has(f))
        .map((f) => files.put(encode(f))),
      session.put(
        { open: next.open, active: next.active, revision },
        "current",
      ),
      tx.done,
    ]);
    this.current = next;
    this.revision = revision;
  }
}
export type WorkflowStorage = Awaited<ReturnType<typeof openStorage>>;
