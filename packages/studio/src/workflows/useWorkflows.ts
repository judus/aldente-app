import { empty } from "../graph/document.js";
import {
  publish,
  type Publication,
} from "../compositions/compositionLibrary.js";
import { useEffect, useRef, useState } from "react";
import type { WorkflowStorage } from "../storage/workflowStorage.js";
import { message } from "../shared/message.js";
import {
  blank,
  changeDocument,
  closeFile,
  create,
  dirty,
  fileById,
  insert,
  openFile,
  patch,
  save,
  suggest,
  type Workflow,
  type Workspace,
} from "./workflows.js";
import { parse } from "../host/host.js";
import { type Values, type Project } from "@maduser/aldente-app/graph";

export type Operation = "Save" | "Save As" | "Rename" | "Delete" | "Close";
export function useWorkflows(storage: WorkflowStorage) {
  const [space, show] = useState(storage.current);
  const [pending, setPending] = useState(false);
  const [issue, setIssue] = useState("");
  const [prompt, ask] = useState<{ operation: Operation; file: Workflow }>();
  const current = useRef(space);
  const writing = useRef(false);
  const active = fileById(space, space.active);
  useEffect(() => {
    if (!pending && !issue) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending, issue]);

  // Coalesce rapid input while preserving transaction order and the latest draft.
  async function flush() {
    if (writing.current) return;
    writing.current = true;
    setPending(true);
    try {
      while (storage.current !== current.current)
        await storage.write(current.current);
      setIssue("");
    } catch (e) {
      setIssue(message(e));
    } finally {
      writing.current = false;
      setPending(false);
    }
  }
  function update(change: (value: Workspace) => Workspace) {
    const next = change(current.current);
    current.current = next;
    show(next);
    if (!issue) void flush();
  }
  function request(operation: Operation, file = active) {
    if (operation === "Save" && file.saved)
      update((w) => save(w, file.id, file.name));
    else if (
      operation === "Close" &&
      (!dirty(file) ||
        (!file.saved && empty(file.doc.root) && !file.doc.definitions.length))
    )
      update((w) => closeFile(w, file.id));
    else ask({ operation, file });
  }
  function submit(name: string, discard = false) {
    if (!prompt) throw Error("No active workflow action");
    const { operation, file } = prompt;
    update((w) => {
      switch (operation) {
        case "Save":
          return save(w, file.id, name);
        case "Save As":
          return insert(w, create(name, file.doc, true));
        case "Rename":
          return patch(w, file.id, { name });
        case "Delete":
          return closeFile(w, file.id, true);
        case "Close":
          return closeFile(discard ? w : save(w, file.id, name), file.id);
      }
    });
    ask(undefined);
  }
  const recovered = useRef(new Map<string, Values>());
  function importFile(name: string, data: unknown, inputs: Values = {}) {
    const doc = parse(data);
    const file = create(suggest(current.current.files, name), doc, false);
    if (Object.keys(inputs).length) recovered.current.set(file.id, inputs);
    update((w) => insert(w, file));
  }
  return {
    space,
    active,
    issue,
    pending,
    prompt,
    request,
    submit,
    importFile,
    recovered: () => recovered.current.get(active.id) ?? {},
    publish: (type: string, input: Publication) => {
      if (issue) throw Error(issue);
      update((w) => ({
        ...w,
        releases: [
          ...w.releases,
          publish(w.releases, fileById(w, active.id), type, input),
        ],
      }));
    },
    dismiss: () => ask(undefined),
    retry: flush,
    add: () => update((w) => insert(w, blank(w.files))),
    open: (id: string) => {
      if (id !== current.current.active) update((w) => openFile(w, id));
    },
    favorite: (file: Workflow) =>
      update((w) => patch(w, file.id, { favorite: !file.favorite })),
    change: (doc: Project) => update((w) => changeDocument(w, active.id, doc)),
  };
}
export type Manager = ReturnType<typeof useWorkflows>;

// Only open tabs own transient editor state. Retiring a tab releases its history.
export function useTab<T>(space: Workspace, init: () => T) {
  const [items, set] = useState(
    () => new Map<string, T>([[space.active, init()]]),
  );
  const active = space.active;
  const item = items.get(active) ?? init();
  if (
    !items.has(active) ||
    [...items.keys()].some((id) => !space.open.includes(id))
  ) {
    const next = new Map([...items].filter(([id]) => space.open.includes(id)));
    next.set(active, item);
    set(next);
  }
  function change(fn: (old: T) => T) {
    set((all) => {
      const previous = all.get(active);
      if (previous === undefined) return all;
      return new Map(all).set(active, fn(previous));
    });
  }
  return [item, change] as const;
}
