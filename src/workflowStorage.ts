import { restoreLibrary, encodeRelease } from "./compositionLibrary.js";
import { openDB, type IDBPDatabase, type DBSchema } from "idb";
import { z } from "zod";
import { demo, parse, server } from "./host.js";
import { ServerStorage } from "./serverStorage.js";
import { create, type Workspace } from "./workflows.js";
import { metadata, record, encode, restore } from "./workspaceCodec.js";
interface Database extends DBSchema {
  releases: { key: string; value: ReturnType<typeof encodeRelease> };
  session: { key: string; value: z.infer<typeof metadata> };
  workflows: { key: string; value: z.infer<typeof record> };
}
// First database initialization imports the single-document studio's local save.
// The source stays untouched and is never consulted once the database is initialized.
function firstWorkspace() {
  if (!demo) throw Error("Missing demo workspace");
  const previous = localStorage.getItem("werft.north-atlantic.1");
  const first = create(
    "North Atlantic",
    previous === null ? demo.initial() : parse(JSON.parse(previous)),
    true,
  );
  return first;
}

export async function openStorage(blocked: () => void) {
  if (server) return ServerStorage.open(server);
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
  readonly persisted = true;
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
