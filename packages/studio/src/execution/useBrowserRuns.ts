import { createContext, useEffect, useRef } from "react";
import type { Result } from "../results/Output.js";
import type { Project } from "@maduser/aldente/graph";
import type { Poster } from "@aldente-example/poster";
import { demo } from "../host/host.js";
import { message } from "../shared/message.js";
import { useTab, type Manager } from "../workflows/useWorkflows.js";
type Session = ReturnType<NonNullable<typeof demo>["run"]>;
type Previews = Map<string, Uint8Array | string>;
export const LocalPreviews = createContext<Previews>(new Map());
type Tab = {
  outputs: Result[];
  previews: Previews;
  running: Session | null;
  review: string | null;
  doc: Project | null;
};
export function useBrowserRuns(
  w: Manager,
  report: (error: string) => void,
  openGallery: () => void,
) {
  const [tab, set] = useTab<Tab>(w.space, () => ({
    outputs: [],
    previews: new Map(),
    running: null,
    review: null,
    doc: null,
  }));
  const active = useRef(w.active.id),
    running = useRef(new Map<string, Session>());
  active.current = w.active.id;
  useEffect(() => {
    for (const [id, session] of running.current)
      if (!w.space.open.includes(id)) session.cancel();
  }, [w.space.open]);
  useEffect(() => {
    const jobs = running.current;
    return () => jobs.forEach((job) => job.cancel());
  }, []);
  async function run() {
    if (!demo || running.current.has(w.active.id)) return;
    report("");
    const results: Result[] = [];
    let previewed = false;
    try {
      const job = demo.run(w.active.doc, (e) => {
        switch (e.kind) {
          case "review":
            set((old) => ({ ...old, review: e.id }));
            break;
          case "preview":
            previewed = true;
            set((old) => ({
              ...old,
              previews: new Map(old.previews).set(e.id, e.value),
            }));
            break;
          case "display":
            results.push({ id: e.id, poster: e.value as Poster });
            break;
          default:
            results.push(e);
        }
      });
      running.current.set(w.active.id, job);
      set((old) => ({
        ...old,
        doc: w.active.doc,
        running: job,
        previews: new Map(),
        review: null,
      }));
      await job.done;
      if (!results.length && !previewed)
        throw Error("Add an output, preview or save node to see a result.");
      set((old) => ({
        ...old,
        outputs: [...results, ...old.outputs].slice(
          0,
          Math.max(results.length, 32),
        ),
      }));
      if (results.length && active.current === w.active.id) openGallery();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        report(message(e));
    } finally {
      running.current.delete(w.active.id);
      set((old) => ({ ...old, running: null, review: null }));
    }
  }
  return {
    ...tab,
    run,
    clear: () => set((old) => ({ ...old, outputs: [], previews: new Map() })),
    resume: () => {
      tab.running?.resume();
      set((old) => ({ ...old, review: null }));
    },
  };
}
