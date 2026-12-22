import { useState, useRef } from "react";
import {
  parse,
  definition,
  find,
  type Project,
  type Scene,
} from "@werft/poster-engine";
import { initial, scene } from "./document.js";
const storage = "werft.north-atlantic.1";
export const message = (e: unknown) =>
  e instanceof Error ? e.message : String(e);
function load() {
  try {
    const raw = localStorage.getItem(storage);
    return {
      doc: raw === null ? initial() : parse(JSON.parse(raw)),
      issue: "",
    };
  } catch (e) {
    return {
      doc: initial(),
      issue: "Cannot load saved workflow. " + message(e),
    };
  }
}
type State = { doc: Project; path: string[]; ids: string[] };
export function useProject() {
  const [saved] = useState(load);
  const [state, setState] = useState<State>({
    doc: saved.doc,
    path: [],
    ids: [],
  });
  const [issue, setIssue] = useState(saved.issue);
  const [error, report] = useState("");
  const past = useRef<State[]>([]),
    future = useRef<State[]>([]);
  const merge = useRef({ key: "", at: 0 });
  const { doc, path, ids } = state;
  const key = path.at(-1) ?? "";
  const graph = scene(doc, key);
  function write(doc: Project) {
    try {
      localStorage.setItem(storage, JSON.stringify(doc));
      setIssue("");
    } catch (e) {
      setIssue("Could not save. " + message(e));
    }
  }
  function apply(next: State, group = "") {
    const time = Date.now();
    if (
      !group ||
      group !== merge.current.key ||
      time - merge.current.at > 600
    ) {
      past.current.push(state);
      if (past.current.length > 80) past.current.shift();
    }
    merge.current = { key: group, at: time };
    future.current = [];
    setState(next);
    if (!issue) write(next.doc);
    report("");
  }
  function edit(
    fn: (g: Scene, d: Project) => void | undefined | string[],
    group = "",
  ) {
    try {
      const draft = structuredClone(doc);
      const selected = fn(scene(draft, key), draft) ?? ids;
      const checked = parse(draft);
      const next = scene(checked, key);
      apply(
        {
          ...state,
          doc: checked,
          ids: selected.filter((id) => next.nodes.some((n) => n.id === id)),
        },
        group,
      );
      return true;
    } catch (e) {
      report(message(e));
      return false;
    }
  }
  function history(redo = false) {
    const [src, dst] = redo ? [future, past] : [past, future];
    const next = src.current.pop();
    if (next) {
      dst.current.push(state);
      merge.current.key = "";
      setState(next);
      if (!issue) write(next.doc);
      report("");
    }
  }
  function go(path: string[]) {
    merge.current.key = "";
    setState({ ...state, path, ids: [] });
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
      key + ":" + id + ":" + field,
    );
  }
  return {
    doc,
    graph,
    ids,
    path,
    key,
    issue,
    error,
    report,
    edit,
    history,
    go,
    open,
    setValue,
    save: () => write(doc),
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    replace: (raw: unknown) => apply({ doc: parse(raw), path: [], ids: [] }),
    select: (ids: string[]) => setState((s) => ({ ...s, ids })),
  };
}
export type Session = ReturnType<typeof useProject>;
