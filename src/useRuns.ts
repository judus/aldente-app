import { useRef } from "react";
import { readResults } from "@werft/poster-engine";
import { message } from "./workflows.js";
import { useTab, type Manager } from "./useWorkflows.js";
export function useRuns(
  w: Manager,
  report: (error: string) => void,
  openGallery: () => void,
) {
  const [tab, set] = useTab<{
    outputs: ReturnType<typeof readResults>;
    busy: boolean;
  }>(w.space, () => ({ outputs: [], busy: false }));
  const current = useRef(w.active.id);
  current.current = w.active.id;
  async function run() {
    set((old) => ({ ...old, busy: true }));
    report("");
    try {
      const res = await fetch("/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(w.active.doc),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok)
        throw Error(
          "Runner returned " +
            res.status +
            ". Check the runner and workflow size.",
        );
      const items = readResults(await res.json());
      if (!items.length)
        throw Error("Add a Print preview node before running.");
      set((old) => ({
        ...old,
        outputs: [...items, ...old.outputs].slice(
          0,
          Math.max(items.length, 32),
        ),
      }));
      if (current.current === w.active.id) openGallery();
    } catch (e) {
      report(message(e));
    } finally {
      set((old) => ({ ...old, busy: false }));
    }
  }
  return { ...tab, run, clear: () => set((t) => ({ ...t, outputs: [] })) };
}
