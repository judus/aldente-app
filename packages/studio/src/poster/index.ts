import "./poster.css";
import type { Project } from "@maduser/aldente/graph";
import type { Result } from "../results/Output.js";
import BrowserWorker from "./worker.ts?worker&inline";
export { catalog, execute } from "@aldente-example/poster";
export { initial } from "./sample.js";
export { Gallery } from "./Gallery.js";
export { Examples } from "./Examples.js";
export { body, swatches, tints, inks, widths } from "./cards.js";

export async function run(doc: Project): Promise<Result[]> {
  const worker = new BrowserWorker();
  let timer: number | undefined;
  try {
    return await new Promise<Result[]>((resolve, reject) => {
      timer = window.setTimeout(
        () => reject(new Error("This run exceeded 15 seconds.")),
        15000,
      );
      worker.onerror = () =>
        reject(new Error("Could not start the browser worker."));
      worker.onmessageerror = () =>
        reject(new Error("Could not read worker output."));
      worker.onmessage = ({
        data,
      }: MessageEvent<{ results: Result[] } | { error: string }>) => {
        if ("error" in data) reject(new Error(data.error));
        else resolve(data.results);
      };
      worker.postMessage(doc);
    });
  } finally {
    window.clearTimeout(timer);
    worker.terminate();
  }
}
