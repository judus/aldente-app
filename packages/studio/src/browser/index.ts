import { NodeLibrary } from "./typescript/library.js";
import "../poster/poster.css";
import { graphEngine, type Project } from "@maduser/aldente/graph";
import { catalog as poster, execute as preview } from "@aldente-example/poster";
import { cvCatalog } from "@aldente-example/cv-studio";
import { builtins, type Effect } from "@maduser/aldente/runtime";
import BrowserWorker from "./worker.ts?worker&inline";
export { initial } from "./sample.js";
export { Gallery } from "../poster/Gallery.js";
export { Examples } from "./Examples.js";
export { body, swatches, tints, inks, widths } from "../poster/cards.js";
export { ImportFile } from "./ImportFile.js";
import { pngSource } from "./pngSource.js";
export const catalog = {
  ...poster,
  ...builtins,
  ...cvCatalog,
  browser_png: pngSource.schema,
};
export const nodes = new NodeLibrary(catalog);
const engine = graphEngine(catalog);
export const execute = (doc: Project): ReturnType<typeof preview> =>
  preview(doc, engine);

export function run(doc: Project, receive: (event: Effect) => void) {
  const worker = new BrowserWorker();
  let timer: number,
    finished = false,
    paused = false;
  let cancel: () => void, timedOut: () => void;
  let deadline = performance.now() + 15000;
  let remaining = 0;
  const done = new Promise<void>((resolve, reject) => {
    timedOut = () => reject(Error("This run exceeded 15 seconds."));
    function arm() {
      timer = window.setTimeout(timedOut, deadline - performance.now());
    }
    cancel = () => reject(new DOMException("Cancelled", "AbortError"));
    worker.onerror = () => reject(Error("Could not start the browser worker."));
    worker.onmessageerror = () =>
      reject(Error("Could not read worker output."));
    worker.onmessage = ({
      data,
    }: MessageEvent<
      { event: Effect } | { error: string } | { done: true }
    >) => {
      if ("error" in data) {
        reject(Error(data.error));
        return;
      }
      if ("done" in data) {
        resolve();
        return;
      }
      if (data.event.kind === "review") {
        window.clearTimeout(timer);
        paused = true;
        remaining = deadline - performance.now();
      }
      receive(data.event);
    };
    arm();
    worker.postMessage({ doc, bindings: nodes.bindings(doc) });
  }).finally(() => {
    finished = true;
    window.clearTimeout(timer);
    worker.terminate();
  });
  return {
    done,
    cancel: () => cancel(),
    resume() {
      if (!paused || finished) return;
      paused = false;
      deadline = performance.now() + remaining;
      timer = window.setTimeout(timedOut, remaining);
      worker.postMessage("resume");
    },
  };
}
