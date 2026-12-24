import { pngSource } from "./pngSource.js";
import { ContractError } from "@maduser/aldente/runtime";
import { createRuntime } from "@maduser/aldente/runtime";
import { posterNodes, posterSignals } from "@aldente-example/poster";
import { cvNodes, cvSignals } from "@aldente-example/cv-studio";
import { message } from "../shared/message.js";
const fonts = import.meta.glob<string>(
  "../../../../examples/cv-studio/assets/*.ttf",
  { eager: true, query: "?inline", import: "default" },
);
const runtime = createRuntime(
  {
    ...posterNodes,
    browser_png: pngSource,
    ...cvNodes((name) => {
      const asset = Object.entries(fonts).find(([path]) =>
        path.endsWith("/" + name),
      )?.[1];
      if (!asset) throw Error("Missing typeface " + name);
      return Uint8Array.from(
        atob(asset.substring(asset.indexOf(",") + 1)),
        (char) => char.charCodeAt(0),
      );
    }),
  },
  { ...posterSignals, ...cvSignals },
);
let resume: (() => void) | undefined;
self.onmessage = async ({ data }: MessageEvent<unknown>) => {
  if (resume) {
    resume();
    resume = undefined;
    return;
  }
  try {
    let budget = 32 * 1024 * 1024,
      events = 512;
    const results = await runtime.run(data, async (event) => {
      if (event.kind === "file")
        budget -= event.data.size + (event.sidecar?.length ?? 0);
      if (event.kind === "preview") budget -= event.value.length;
      if (--events < 0 || budget < 0)
        throw new ContractError(
          "Demo output limit reached. Reduce the number or size of outputs.",
        );
      self.postMessage({ event });
      if (event.kind === "review")
        await new Promise<void>((resolve) => {
          resume = resolve;
        });
    });
    for (const [name, value] of Object.entries(results)) {
      if (typeof value === "object") continue;
      self.postMessage({
        event: { kind: "output", id: name, title: name, value: String(value) },
      });
    }
    self.postMessage({ done: true });
  } catch (error) {
    self.postMessage({ error: message(error) });
  }
};
