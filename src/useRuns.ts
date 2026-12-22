import { useState } from "react";
import { readResults, type Project } from "@werft/poster-engine";
import { message } from "./useProject.js";
export function useRuns(
  doc: Project,
  report: (error: string) => void,
  openGallery: () => void,
) {
  const [outputs, setOutputs] = useState<ReturnType<typeof readResults>>([]);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    report("");
    try {
      const res = await fetch("/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(doc),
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
      setOutputs((old) =>
        [...items, ...old].slice(0, Math.max(items.length, 32)),
      );
      openGallery();
    } catch (e) {
      report(message(e));
    } finally {
      setBusy(false);
    }
  }
  return { run, outputs, busy, clear: () => setOutputs([]) };
}
