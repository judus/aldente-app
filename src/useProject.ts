import {
  frozen,
  localize,
  switchVersion,
  prune,
  type Release,
} from "./compositionLibrary.js";
import { parse } from "./host.js";
import {
  definition,
  find,
  type Project,
  type Scene,
} from "@werft/poster-engine";
import { scene } from "./document.js";
import { message } from "./workflows.js";
import { useTab, type Manager } from "./useWorkflows.js";
import type { Viewport } from "@werft/graph-web";

type Position = { path: string[]; ids: string[] };
type State = Position & { doc: Project };
type SessionState = Position & {
  past: State[];
  future: State[];
  group: string;
  at: number;
  error: string;
  views: Map<string, Viewport>;
};
export function useProject(w: Manager) {
  const [tab, set] = useTab<SessionState>(w.space, () => ({
    path: [],
    ids: [],
    past: [],
    future: [],
    group: "",
    at: 0,
    error: "",
    views: new Map(),
  }));
  const { doc } = w.active;
  const locked = frozen(doc);
  const { ids, path } = tab;
  const state = { doc, ids, path };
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
          doc: checked,
          ids: selected.filter((id) => next.nodes.some((n) => n.id === id)),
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
    w.change(next.doc);
    set((t) => ({
      ...t,
      path: next.path,
      ids: next.ids,
      group: "",
      error: "",
      past: redo ? [...t.past, state] : t.past.slice(0, -1),
      future: redo ? t.future.slice(0, -1) : [...t.future, state],
    }));
  }
  function go(path: string[]) {
    if (path.some((id) => locked.has(id))) {
      report("Make this instance local to edit its definition.");
      return;
    }
    set((t) => ({ ...t, path, ids: [], group: "" }));
  }
  function open(type: string) {
    definition(doc, type);
    go([...path, type]);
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
    key,
    error: tab.error,
    views: tab.views,
    report,
    edit,
    history,
    go,
    open,
    setValue,
    canUndo: !!tab.past.length,
    canRedo: !!tab.future.length,
    replace: (raw: unknown) => apply({ doc: parse(raw), path: [], ids: [] }),
    select: (ids: string[]) => set((t) => ({ ...t, ids })),
  };
}
export type Session = ReturnType<typeof useProject>;
