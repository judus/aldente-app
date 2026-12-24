import type { NodeLibrary } from "./typescript/library.js";
import type { NodeDefinition } from "@maduser/aldente/runtime";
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
const stock = {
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
};
// Load a module only if its node is actually reached. The worker owns this run.
function binding({
  schema,
  code,
}: ReturnType<NodeLibrary["bindings"]>[number]): NodeDefinition {
  let loaded: NodeDefinition["execute"] | undefined;
  return {
    schema,
    async execute(context) {
      if (!loaded) {
        const url = URL.createObjectURL(
          new Blob([code], { type: "text/javascript" }),
        );
        try {
          const module = await import(/* @vite-ignore */ url);
          if (typeof module.execute !== "function")
            throw new ContractError("Missing execute() in " + schema.title);
          loaded = module.execute as NodeDefinition["execute"];
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      return loaded(context);
    },
  };
}
type Start = { doc: unknown; bindings: ReturnType<NodeLibrary["bindings"]> };
let resume: (() => void) | undefined;
self.onmessage = async ({ data }: MessageEvent<Start>) => {
  if (resume) {
    resume();
    resume = undefined;
    return;
  }
  try {
    let budget = 32 * 1024 * 1024,
      events = 512;
    const runtime = createRuntime(
      {
        ...stock,
        ...Object.fromEntries(data.bindings.map((b) => [b.type, binding(b)])),
      },
      { ...posterSignals, ...cvSignals },
    );
    const results = await runtime.run(data.doc, async (event) => {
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
