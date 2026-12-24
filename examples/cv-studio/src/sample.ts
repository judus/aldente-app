import type { Project, Block, Values } from "@maduser/aldente/graph";
function node(
  id: string,
  type: string,
  x: number,
  y: number,
  values: Values = {},
): Block {
  return { id, type: type + "_v1", position: { x, y }, values };
}
function wire(node: string, port: string, target: string, input: string) {
  return { from: { node, port }, to: { node: target, port: input } };
}
export function cvReview(yaml: string): Project {
  return {
    format: 1,
    definitions: [],
    root: {
      nodes: [
        node("source", "yaml_document", 0, 0, { mode: "paste", yaml }),
        node("contents", "cv_contents", 350, 0),
        node("personal", "cv_project_edition", 700, 0),
        node("palette", "document_palette", 0, 380),
        node("type", "document_typography", 350, 380),
        node("page", "document_page", 700, 380),
        node("render", "cv_render", 1060, 0),
        {
          ...node("proof", "preview_pdf", 1410, 0, { pause: true }),
          size: { width: 500, height: 796 },
        },
        node("download", "save_pdf", 1970, 0, {
          filename: "Mira-Linden-<YYYY-MM-DD>.pdf",
          workflow: "sidecar",
        }),
      ],
      cables: [
        wire("source", "document", "contents", "document"),
        wire("contents", "cv", "personal", "cv"),
        wire("personal", "edition", "render", "edition"),
        {
          ...wire("palette", "palette", "render", "palette"),
          waypoints: [
            { x: 330, y: 316 },
            { x: 990, y: 316 },
          ],
        },
        {
          ...wire("type", "typography", "render", "typography"),
          waypoints: [
            { x: 680, y: 350 },
            { x: 1010, y: 350 },
          ],
        },
        wire("page", "page", "render", "page"),
        wire("render", "pdf", "proof", "document"),
        wire("proof", "pdf", "download", "pdf"),
      ],
    },
  };
}
