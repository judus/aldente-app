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

function wire(source: string, port: string, target: string, input: string) {
  return { from: { node: source, port }, to: { node: target, port: input } };
}

export function tides(): Project {
  return {
    format: 1,
    definitions: [],
    root: {
      nodes: [
        {
          ...block("decode_list", { x: 0, y: 0 }, "json"),
          values: { json: '["North", "Sea", "Atlantic", "Sea"]' },
        },
        block("for_each_v1", { x: 385, y: 0 }, "loop"),
        block("equals", { x: 50, y: 300 }, "match"),
        block("select", { x: 470, y: 330 }, "pick"),
        block("encode_list", { x: 770, y: 0 }, "encode"),
        block("output_text_v1", { x: 1150, y: 0 }, "out"),
      ],
      cables: [
        wire("json", "result", "loop", "collection"),
        wire("loop", "send", "match", "text"),
        wire("match", "result", "pick", "condition"),
        wire("loop", "send", "pick", "no"),
        wire("pick", "result", "loop", "return"),
        wire("loop", "results", "encode", "items"),
        wire("encode", "result", "out", "text"),
      ],
    },
  };
}

export function printShop(): Project {
  return {
    format: 1,
    definitions: [],
    root: {
      nodes: [
        {
          ...block("integer", { x: 0, y: 150 }, "quantity"),
          title: "Poster quantity",
          values: { number: 8 },
        },
        {
          ...block("math", { x: 360, y: 150 }, "price"),
          title: "Subtotal · CHF",
          values: { b: 15 },
        },
        { ...block("compare", { x: 720, y: 0 }, "limit"), values: { b: 150 } },
        block("format_number", { x: 720, y: 300 }, "format"),
        {
          ...block("select", { x: 1080, y: 0 }, "shipping"),
          values: { yes: "Free shipping", no: "Standard shipping" },
        },
        {
          ...block("join_text", { x: 1080, y: 300 }, "report"),
          values: { separator: " CHF · " },
        },
        block("output_text_v1", { x: 1440, y: 300 }, "out"),
      ],
      cables: [
        wire("quantity", "result", "price", "a"),
        wire("price", "result", "limit", "a"),
        wire("limit", "result", "shipping", "condition"),
        wire("price", "result", "format", "number"),
        wire("format", "result", "report", "first"),
        wire("shipping", "result", "report", "second"),
        wire("report", "result", "out", "text"),
      ],
    },
  };
}
