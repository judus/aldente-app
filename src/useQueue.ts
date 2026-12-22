import { useEffect, useState } from "react";
import { server, type Run, type RunDetail } from "./host.js";
import { useTab, type Manager } from "./useWorkflows.js";
import { message } from "./workflows.js";
import type { Values, Project } from "@werft/graph-model";

export const active = (run: Run) =>
  !["completed", "completed_with_errors", "failed", "cancelled"].includes(
    run.status,
  );
function validPoint(doc: Project, address: string) {
  let scene = doc.root;
  const path = address.split("/");
  for (const [i, id] of path.entries()) {
    const node = scene.nodes.find((n) => n.id === id);
    if (!node) return false;
    if (i === path.length - 1) return true;
    const def = doc.definitions.find((d) => d.id === node.type);
    if (!def) return false;
    scene = def.graph;
  }
  return false;
}
export type Points = Record<string, string>;
export type Queue = ReturnType<typeof useQueue>;

export function useQueue(
  w: Manager,
  report: (m: string) => void,
  show: () => void,
) {
  const [rows, setRows] = useState<Run[]>([]);
  const [selected, select] = useState<string>();
  const [detail, setDetail] = useState<RunDetail>();
  const [issue, setIssue] = useState("");
  const [epoch, bump] = useState(0);
  const [hidden, hide] = useState<string>();
  const [points, setPoints] = useTab<Points>(w.space, () => ({}));
  const [exceptions, breakOn] = useState("never");
  const [dialog, options] = useState(false);
  const file = w.active;
  const refresh = () => bump((n) => n + 1);
  useEffect(() => {
    const api = server;
    if (!api) return;
    let disposed = false;
    let timer: number;
    let revision = -1;
    async function load() {
      if (!api) return;
      let delay = 3000;
      try {
        const list = await api.queue();
        if (disposed) return;
        setRows(list);
        if (list.some(active)) delay = 450;
        const current = list.find((r) => r.id === selected);
        if (selected && (!current || current.revision !== revision)) {
          const result = await api.detail(selected);
          if (disposed) return;
          revision = result.revision;
          setDetail(result);
        }
        setIssue("");
      } catch (error) {
        if (!disposed) setIssue(message(error));
      }
      if (!disposed) timer = window.setTimeout(() => void load(), delay);
    }
    void load();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [selected, epoch]);
  const run = detail?.id === selected ? detail : undefined;
  const here = run?.workflow === file.id ? run : undefined;
  const live = here && active(here) ? here : undefined;
  function focus(id: string) {
    select(id);
    hide(undefined);
    refresh();
    show();
  }
  async function submit(
    inputs: Values = {},
    copies = 1,
    next = false,
    debug = true,
  ) {
    if (!server) return;
    try {
      const result = await server.enqueue({
        workflow: file.id,
        name: file.name,
        document: file.doc,
        inputs,
        copies,
        next,
        exceptions: debug ? exceptions : "never",
        breakpoints: debug
          ? Object.fromEntries(
              Object.entries(points).filter(([id]) => validPoint(file.doc, id)),
            )
          : {},
      });
      report("");
      options(false);
      focus(result.id);
    } catch (error) {
      report(message(error));
      options(false);
    }
  }
  async function command(action: string, id = selected, data?: unknown) {
    if (!server || !id) return;
    try {
      await server.command(id, action, data);
      refresh();
      report("");
    } catch (error) {
      report(message(error));
      refresh();
    }
  }
  function toggle(node: string, phase = "after") {
    const armed = live?.breakpoints ?? points;
    const value = armed[node] === phase ? "off" : phase;
    setPoints((old) => {
      const updated = { ...old };
      if (value === "off") delete updated[node];
      else updated[node] = value;
      return updated;
    });
    if (live) void command("breakpoints", live.id, { node, phase: value });
  }
  return {
    rows,
    selected,
    run,
    here,
    live,
    issue,
    points: live?.breakpoints ?? points,
    toggle,
    command,
    exceptions,
    breakOn,
    dialog,
    options,
    submit,
    recovered: w.recovered,
    focus,
    outputs:
      here && hidden !== here.id ? here.outputs.filter((o) => !o.preview) : [],
    clear: () => hide(here?.id),
  };
}
