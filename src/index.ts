import { z } from "zod";
import {
  expand,
  same,
  target,
  type Binding,
  type Endpoint,
  type Cable,
} from "@werft/graph-web/compositions";
const id = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,64}$/)
  .refine((x) => !(x in Object.prototype));
const endpoint = z.strictObject({ node: id, port: id });
const bindings = z.array(z.strictObject({ id, target: endpoint })).max(128);
const coord = z.number().min(-1e6).max(1e6);
const graph = z.strictObject({
  nodes: z
    .array(
      z.strictObject({
        id,
        position: z.strictObject({ x: coord, y: coord }),
        type: id,
        values: z.record(
          id,
          z.union([z.string().max(120), z.number(), z.boolean()]),
        ),
      }),
    )
    .max(500),
  cables: z.array(z.strictObject({ from: endpoint, to: endpoint })).max(1000),
});
const document = z.strictObject({
  format: z.literal(1),
  root: graph,
  definitions: z
    .array(
      z.strictObject({
        id,
        name: z.string().trim().min(1).max(48),
        graph: graph.refine((g) => g.nodes.length > 0),
        inputs: bindings,
        outputs: bindings,
        parameters: bindings,
      }),
    )
    .max(64),
});
export type Project = z.infer<typeof document>;
export type Definition = Project["definitions"][number];
export type Scene = Project["root"];
export type Block = Scene["nodes"][number];
export type Values = Block["values"];
export type Control = { key: string; label: string } & (
  | { kind: "integer"; min: number; max: number; initial: number }
  | { kind: "line" | "text"; initial: string }
  | { kind: "toggle"; initial: boolean }
  | { kind: "menu" | "cycle"; options: string[]; initial: string }
);
export const schemes = {
  Fjord: ["#0d3045", "#3282a1", "#ffad6b", "#75ddf5"],
  Lagoon: ["#052e37", "#1c8d81", "#fae9ac", "#63efce"],
  Dusk: ["#27183c", "#664b8a", "#fa8788", "#f3baff"],
  Ink: ["#151b22", "#434e58", "#eeeeea", "#abb8c1"],
} as const;
export type Signal = "text" | "palette" | "waves";
export type Socket = { id: string; label: string; signal: Signal };
export type Spec = {
  title: string;
  inputs: Socket[];
  outputs: Socket[];
  controls: Control[];
};
const names = { text: "Text layer", palette: "Palette", waves: "Wave field" };
const socket = (signal: Signal): Socket => ({
  id: signal,
  label: names[signal],
  signal,
});
function source(signal: Signal, label: string, controls: Control[]): Spec {
  return {
    title: names[signal],
    inputs: [],
    outputs: [{ ...socket(signal), label }],
    controls,
  };
}
export const catalog: Record<string, Spec> = {
  text: source("text", "Type", [
    { key: "caps", label: "All caps", kind: "toggle", initial: false },
    {
      key: "size",
      label: "Size",
      kind: "integer",
      min: 12,
      max: 80,
      initial: 47,
    },
    {
      key: "align",
      label: "Align",
      kind: "cycle",
      initial: "Left",
      options: ["Left", "Center", "Right"],
    },
    {
      key: "face",
      label: "Typeface",
      kind: "menu",
      initial: "Sans",
      options: ["Sans", "Serif", "Mono"],
    },
    {
      key: "series",
      label: "Series",
      kind: "line",
      initial: "Field recordings   /   01",
    },
    { key: "title", label: "Title", kind: "text", initial: "North\nAtlantic" },
  ]),
  palette: source("palette", "Colors", [
    {
      key: "scheme",
      label: "Scheme",
      kind: "cycle",
      initial: "Fjord",
      options: Object.keys(schemes),
    },
    { key: "sun", label: "Sun", kind: "toggle", initial: true },
  ]),
  waves: source("waves", "Waves", [
    {
      key: "height",
      label: "Height",
      kind: "integer",
      min: 0,
      max: 60,
      initial: 26,
    },
    {
      key: "frequency",
      label: "Frequency",
      kind: "integer",
      min: 1,
      max: 20,
      initial: 6,
    },
    {
      key: "spacing",
      label: "Spacing",
      kind: "integer",
      min: 2,
      max: 15,
      initial: 4,
    },
  ]),
  print: {
    title: "Print preview",
    inputs: [socket("palette"), socket("text"), socket("waves")],
    outputs: [],
    controls: [],
  },
};
function need<T>(v: T | undefined, message: string): T {
  if (v === undefined) throw Error(message);
  return v;
}
function unique(list: { id: string }[]) {
  if (new Set(list.map((x) => x.id)).size !== list.length)
    throw Error("Duplicate ID");
}
export function find(g: Scene, key: string) {
  return need(
    g.nodes.find((n) => n.id === key),
    "Unknown node",
  );
}
export function definition(doc: Project, type: string) {
  return need(
    doc.definitions.find((d) => d.id === type),
    "Unknown composition",
  );
}
export function accepts(c: Control, v: unknown) {
  switch (c.kind) {
    case "integer":
      return (
        typeof v === "number" && Number.isInteger(v) && v >= c.min && v <= c.max
      );
    case "toggle":
      return typeof v === "boolean";
    case "menu":
    case "cycle":
      return typeof v === "string" && c.options.includes(v);
    default:
      return typeof v === "string" && v.length <= 120;
  }
}
export function describe(doc: Project) {
  const specs = new Map(Object.entries(catalog));
  const visiting = new Set<string>();
  function spec(type: string): Spec {
    const known = specs.get(type);
    if (known) return known;
    const d = definition(doc, type);
    if (visiting.has(type)) throw Error("Recursive composition");
    visiting.add(type);
    const ports = (side: "inputs" | "outputs") =>
      d[side].map((b) => ({ ...port(d.graph, b.target, side), id: b.id }));
    const controls = d.parameters.map((b) => {
      const n = find(d.graph, b.target.node);
      const c = need(
        spec(n.type).controls.find((x) => x.key === b.target.port),
        "Missing parameter",
      );
      return { ...c, key: b.id };
    });
    const result = {
      title: d.name,
      inputs: ports("inputs"),
      outputs: ports("outputs"),
      controls,
    };
    visiting.delete(type);
    specs.set(type, result);
    return result;
  }
  function port(g: Scene, e: Endpoint, side: "inputs" | "outputs") {
    return need(
      spec(find(g, e.node).type)[side].find((s) => s.id === e.port),
      "Missing " + side + " port",
    );
  }
  return { spec, port };
}
export function compatible(doc: Project, g: Scene, c: Cable) {
  const { port } = describe(doc);
  return (
    port(g, c.from, "outputs").signal === port(g, c.to, "inputs").signal &&
    !doc.definitions.some(
      (d) => d.graph === g && d.inputs.some((b) => same(b.target, c.to)),
    )
  );
}
export function check(doc: Project) {
  unique(doc.definitions);
  const { spec } = describe(doc);
  const counts = new Map<string, number>();
  const active = new Set<string>();
  function validate(g: Scene): number {
    unique(g.nodes);
    let count = 0;
    for (const n of g.nodes) {
      const s = spec(n.type);
      if (!Object.hasOwn(catalog, n.type)) {
        if (active.has(n.type)) throw Error("Recursive composition");
        active.add(n.type);
        const size =
          counts.get(n.type) ?? validate(definition(doc, n.type).graph);
        counts.set(n.type, size);
        count += size;
        active.delete(n.type);
      }
      if (++count > 500) throw Error("Limit of 500 expanded nodes exceeded");
      for (const [k, v] of Object.entries(n.values)) {
        const field = need(
          s.controls.find((c) => c.key === k),
          "Unknown property",
        );
        if (!accepts(field, v)) throw Error("Invalid " + field.label);
      }
    }
    const used = new Set<string>();
    for (const c of g.cables) {
      if (!compatible(doc, g, c)) throw Error("Incompatible or exposed input");
      const key = c.to.node + "." + c.to.port;
      if (used.has(key)) throw Error("Input already connected");
      used.add(key);
    }
    // Composition boundaries are opaque to editing, so reject cycles at this level too.
    const seen = new Set<string>(),
      stack = new Set<string>();
    function visit(k: string) {
      if (stack.has(k)) throw Error("Circular connection");
      if (seen.has(k)) return;
      stack.add(k);
      for (const c of g.cables) if (c.from.node === k) visit(c.to.node);
      stack.delete(k);
      seen.add(k);
    }
    for (const n of g.nodes) visit(n.id);
    return count;
  }
  for (const d of doc.definitions) {
    if (Object.hasOwn(catalog, d.id)) throw Error("Reserved node type");
    for (const list of [d.inputs, d.outputs, d.parameters]) {
      unique(list);
      unique(list.map((b) => ({ id: b.target.node + "." + b.target.port })));
    }
    spec(d.id);
    if (!counts.has(d.id)) counts.set(d.id, validate(d.graph));
  }
  validate(doc.root);
  return doc;
}
export function parse(raw: unknown) {
  const result = document.safeParse(raw);
  if (!result.success)
    throw Error(
      "Invalid workflow at " + result.error.issues[0]?.path.join("."),
    );
  return check(result.data);
}
export function values(doc: Project, n: Block): Values {
  const { spec } = describe(doc);
  function value(item: Block, key: string): string | number | boolean {
    const explicit = item.values[key];
    if (explicit !== undefined) return explicit;
    const d = doc.definitions.find((x) => x.id === item.type);
    if (!d)
      return need(
        spec(item.type).controls.find((c) => c.key === key),
        "Missing default",
      ).initial;
    const e = target(d.parameters, key);
    return value(find(d.graph, e.node), e.port);
  }
  return Object.fromEntries(
    spec(n.type).controls.map((c) => [c.key, value(n, c.key)]),
  );
}
export function instantiate(d: Definition, instance: Block) {
  const nodes = d.graph.nodes.map((n) => ({ ...n, values: { ...n.values } }));
  for (const [key, value] of Object.entries(instance.values)) {
    const e = target(d.parameters, key);
    need(
      nodes.find((n) => n.id === e.node),
      "Missing parameter node",
    ).values[e.port] = value;
  }
  return { nodes, cables: d.graph.cables };
}
export function compile(doc: Project) {
  check(doc);
  let g = doc.root;
  let item: Block | undefined;
  while ((item = g.nodes.find((n) => !Object.hasOwn(catalog, n.type)))) {
    const d = definition(doc, item.type);
    const prefix = item.id + "/";
    g = expand(g, item.id, instantiate(d, item), d, (n) => prefix + n.id).graph;
  }
  return g;
}
export type Poster = Partial<Record<Signal, Values>>;
export function execute(doc: Project) {
  const g = compile(doc);
  return g.nodes
    .filter((n) => n.type === "print")
    .map((n) => {
      const poster: Poster = {};
      for (const c of g.cables)
        if (c.to.node === n.id) {
          const source = find(g, c.from.node);
          poster[source.type as Signal] = values(doc, source);
        }
      return { id: n.id, poster };
    });
}
export function readResults(raw: unknown) {
  const result = z
    .array(
      z.strictObject({
        id: z.string().min(1),
        poster: z.strictObject({
          text: z.unknown().optional(),
          waves: z.unknown().optional(),
          palette: z.unknown().optional(),
        }),
      }),
    )
    .max(500)
    .parse(raw);
  for (const { poster } of result)
    for (const [signal, v] of Object.entries(poster)) {
      const controls = need(catalog[signal], "Unknown signal").controls;
      if (
        !v ||
        typeof v !== "object" ||
        Object.keys(v).length !== controls.length ||
        controls.some((c) => !accepts(c, Reflect.get(v, c.key)))
      )
        throw Error("Invalid render output");
    }
  return result as { id: string; poster: Poster }[];
}
export function rebind(list: Binding[], change: (e: Endpoint) => Endpoint) {
  return list.map((b) => ({ ...b, target: change(b.target) }));
}
