import type { Project } from "@maduser/aldente/graph";
import { block } from "../graph/blocks.js";
export function initial(): Project {
  return {
    format: 1,
    definitions: [],
    root: {
      nodes: [
        block("text", { x: 0, y: 152 }, "type"),
        block("palette", { x: 375, y: 0 }, "colors"),
        block("waves", { x: 375, y: 265 }, "wave"),
        block("print", { x: 735, y: 126 }, "poster"),
      ],
      cables: Object.entries({
        palette: "colors",
        text: "type",
        waves: "wave",
      }).map(([port, node]) => ({
        from: { node, port },
        to: { node: "poster", port },
      })),
    },
  };
}
