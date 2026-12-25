import {
  frozen,
  localize,
  switchVersion,
  prune,
  type Release,
} from "../compositions/compositionLibrary.js";
import { parse, check, catalog } from "../host/host.js";
import {
  definition,
  missingNodes,
  find,
  type Project,
  type Scene,
} from "@maduser/aldente-app/graph";
import { scene, items } from "./document.js";
import { message } from "../shared/message.js";
import { useTab, type Manager } from "../workflows/useWorkflows.js";
import type { Viewport } from "@maduser/aldente-app/editor";

type Position = { path: string[]; instances: string[]; ids: string[] };
type State = Position & { doc: Project };
type SessionState = Position & {
  past: State[];
  future: State[];
  group: string;
  at: number;
  error: string;
  bookmarks: Map<string, Map<string, Viewport>>;
  views: Map<string, Viewport>;
};
export function useProject(w: Manager) {
  const [tab, set] = useTab<SessionState>(w.space, () => ({
    path: [],
    instances: [],
    ids: [],
    past: [],
    future: [],
    group: "",
    at: 0,
    error: "",
    bookmarks: new Map(),
    views: new Map(),
  }));
  const { doc } = w.active;
  const locked = frozen(doc);
  const { missing, affected } = missingNodes(catalog, doc);
  const blocked = missing.size
    ? "Missing " +
      (missing.size === 1 ? "node" : "nodes") +
      " · " +
      [...missing].join(", ")
    : "";
  const { ids, path, instances } = tab;
  const state = { doc, ids, path, instances };
  const key = path.at(-1) ?? "";
  const graph = scene(doc, key);
  function report(error: string) {
    set((t) => ({ ...t, error }));
  }
  function apply(next: State, group = "") {
    const time = Date.now();
    const merge =
      doc !== w.active.saved &&
      group &&
      group === tab.group &&
      time - tab.at <= 600;
    w.change(next.doc);
    set((t) => ({
      ...t,
      path: next.path,
      instances: next.instances,
      ids: next.ids,
      past: merge ? t.past : [...t.past.slice(-79), state],
      future: [],
      at: time,
      group,
      error: "",
    }));
  }
  function edit(
    fn: (g: Scene, d: Project) => void | string[],
    { group, failure = "" }: { group?: string; failure?: string } = {},
  ) {
    try {
      const draft = structuredClone(doc);
      const selected = fn(scene(draft, key), draft) ?? ids;
      prune(draft);
      const checked = parse(draft);
      const next = scene(checked, key);
      apply(
        {
          path,
          instances,
          doc: checked,
          ids: selected.filter((id) => items(next).some((n) => n.id === id)),
        },
        group,
      );
      return true;
    } catch (e) {
      report(failure + message(e));
      return false;
    }
  }
  function history(redo = false) {
    const next = (redo ? tab.future : tab.past).at(-1);
    if (!next) return;
    // A saved node schema may have changed since this snapshot was recorded.
    try {
      check(next.doc);
    } catch (e) {
      report(
        "This history entry is incompatible with the current nodes. " +
          message(e),
      );
      return;
    }
    w.change(next.doc);
    set((t) => ({
      ...t,
      path: next.path,
      instances: next.instances,
      ids: next.ids,
      group: "",
      error: "",
      past: redo ? [...t.past, state] : t.past.slice(0, -1),
      future: redo ? t.future.slice(0, -1) : [...t.future, state],
    }));
  }
  function go(
    path: string[],
    trail = path.every((id, i) => id === tab.path[i])
      ? instances.slice(0, path.length)
      : [],
  ) {
    if (path.some((id) => locked.has(id))) {
      report("Make this instance local to edit its definition.");
      return;
    }
    set((t) => ({ ...t, path, instances: trail, ids: [], group: "" }));
  }
  function open(type: string, id: string) {
    definition(doc, type);
    go([...path, type], [...instances, id]);
  }
  function setValue(id: string, field: string, v: string | number | boolean) {
    edit(
      (g) => {
        find(g, id).values[field] = v;
      },
      { group: key + ":" + id + ":" + field },
    );
  }
  return {
    doc,
    graph,
    library: w.space.releases,
    missing,
    affected,
    blocked,
    locked,
    makeLocal: (id: string) =>
      edit((g, d) => {
        localize(d, find(g, id));
        return [id];
      }),
    updateVersion: (id: string, r: Release) =>
      edit(
        (g, d) => {
          switchVersion(d, find(g, id), r);
          return [id];
        },
        {
          failure:
            "Could not use v" + r.version + ". This instance is unchanged. ",
        },
      ),
    ids,
    path,
    address: (id: string) => [...instances, id].join("/"),
    placed: instances.length === path.length,
    key,
    error: tab.error,
    views: tab.views,
    bookmarks: tab.bookmarks.get(key) ?? new Map<string, Viewport>(),
    bookmark: (name: string, v?: Viewport) =>
      set((t) => {
        const bookmarks = new Map(t.bookmarks),
          entries = new Map(bookmarks.get(key));
        if (v) entries.set(name, v);
        else entries.delete(name);
        bookmarks.set(key, entries);
        return { ...t, bookmarks };
      }),
    report,
    edit,
    history,
    go,
    open,
    setValue,
    canUndo: !!tab.past.length,
    canRedo: !!tab.future.length,
    replace: (raw: unknown) =>
      apply({ doc: parse(raw), path: [], instances: [], ids: [] }),
    select: (ids: string[]) => set((t) => ({ ...t, ids })),
  };
}
export type Session = ReturnType<typeof useProject>;
