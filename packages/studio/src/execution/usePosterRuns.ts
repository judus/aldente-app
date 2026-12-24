import type { Result } from "../results/Output.js";
import { useRef } from "react";
import { demo } from "../host/host.js";
import { message } from "../shared/message.js";
import { useTab, type Manager } from "../workflows/useWorkflows.js";
export function usePosterRuns(
  w: Manager,
  report: (error: string) => void,
  openGallery: () => void,
) {
  const [tab, set] = useTab<{
    outputs: Result[];
    busy: boolean;
  }>(w.space, () => ({ outputs: [], busy: false }));
  const current = useRef(w.active.id);
  current.current = w.active.id;
  async function run() {
    set((old) => ({ ...old, busy: true }));
    report("");
    try {
      if (!demo) throw Error("Missing browser runtime");
      const items = await demo.run(w.active.doc);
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
