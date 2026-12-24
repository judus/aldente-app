import { configured, specialize, matches, resultType } from "./instance.js";
export { route, maxTextLength, type Route } from "./schema.js";
import {
  expand,
  same,
  target,
  type Binding,
  type Endpoint,
  type Cable,
} from "@werft/graph-web/compositions";
import { type Socket, type Spec, type Control } from "./catalog.js";
import {
  document,
  workflowBytes,
  type Project,
  type Scene,
  type Block,
  type Values,
  type Definition,
} from "./schema.js";
export * from "./catalog.js";
export {
  workflowBytes,
  type Annotation,
  type Project,
  type Scene,
  type Block,
  type Values,
  type Definition,
} from "./schema.js";
/** A loop's per-item path and its completion are distinct dependency vertices. */
export function loopLink({ from, to }: Cable, loops: ReadonlySet<string>) {
  return {
    feedback: loops.has(to.node) && to.port === "return",
    completion:
      loops.has(from.node) && ["results", "resultCount"].includes(from.port),
    perItem:
      loops.has(from.node) && ["send", "index", "count"].includes(from.port),
  };
}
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
export const isHexColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[a-fA-F0-9]{6}$/.test(value);
export function accepts(c: Control, v: unknown) {
  switch (c.kind) {
    case "line":
      return (
        typeof v === "string" && !/[\r\n]/.test(v) && v.length <= c.maxLength
      );
    case "color":
      return isHexColor(v);
    case "dropdown":
      return c.options.some((option) => option.value === v);
    case "number":
    case "slider":
    case "knob": {
      if (
        typeof v !== "number" ||
        !Number.isFinite(v) ||
        v < c.min ||
        v > c.max ||
        (c.numeric === "int" && !Number.isSafeInteger(v))
      )
        return false;
      const ticks = (v - c.min) / c.step;
      return Math.abs(ticks - Math.round(ticks)) <= 1e-7;
    }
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
      return typeof v === "string" && v.length <= c.maxLength;
  }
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
export function graphEngine(catalog: Readonly<Record<string, Spec>>) {
  function describe(doc: Project) {
    const specs = new Map(Object.entries(catalog));
    const visiting = new Set<string>();
    function ports(d: Definition, g: Scene, side: "inputs" | "outputs") {
      return d[side].map((b) => {
        const socket = port(g, b.target, side);
        if (socket.signal === "$R")
          throw Error("Return belongs inside the loop");
        return { ...socket, id: b.id };
      });
    }
    function spec(type: string): Spec {
      const known = specs.get(type);
      if (known) return known;
      const d = definition(doc, type);
      if (visiting.has(type)) throw Error("Recursive composition");
      visiting.add(type);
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
        category: "Compositions",
        inputs: ports(d, d.graph, "inputs"),
        outputs: ports(d, d.graph, "outputs"),
        controls,
      };
      visiting.delete(type);
      specs.set(type, result);
      return result;
    }
    const instances = new WeakMap<Block, Spec>();
    const resolving = new Set<Block>();
    const bindings = new WeakMap<Scene, Map<string, Socket>>();
    // A composition can carry a generic value through several inner nodes.
    // Bind external cables to this instance only, keeping the definition reusable.
    function composition(
      n: Block,
      base: Spec,
      source: (id: string) => Socket | undefined,
    ): Spec {
      if (n.asType) throw Error("Unexpected composition settings");
      const inputs = new Map<string, Socket>();
      const d = definition(doc, n.type);
      for (const input of base.inputs) {
        if (!input.variable) continue;
        const ref = source(input.id);
        if (!ref || ref.signal === "$T") continue;
        const e = target(d.inputs, input.id);
        inputs.set(e.node + "." + e.port, ref);
      }
      if (!inputs.size) return base;
      const child = instantiate(d, n);
      bindings.set(child, inputs);
      for (const cable of child.cables) {
        if (!compatible(child, cable))
          throw Error("Incompatible composition connection");
      }
      return {
        ...base,
        inputs: ports(d, child, "inputs"),
        outputs: ports(d, child, "outputs"),
      };
    }
    function instance(g: Scene, n: Block): Spec {
      const known = instances.get(n);
      if (known) return known;
      if (resolving.has(n)) throw Error("Circular connection");
      resolving.add(n);
      const base = configured(spec(n.type), n);
      function source(id: string): Socket | undefined {
        const wire = g.cables.find(
          (c) => c.to.node === n.id && c.to.port === id,
        );
        return wire
          ? port(g, wire.from, "outputs")
          : bindings.get(g)?.get(n.id + "." + id);
      }
      const result = Object.hasOwn(catalog, n.type)
        ? specialize(base, n, source)
        : composition(n, base, source);
      resolving.delete(n);
      instances.set(n, result);
      return result;
    }
    // Send is available while resolving the body. Only Results depends on Return.
    const finished = new WeakMap<Block, Socket>();
    const finishing = new Set<Block>();
    function port(g: Scene, e: Endpoint, side: "inputs" | "outputs"): Socket {
      const n = find(g, e.node);
      const info = instance(g, n);
      const socket = need(
        info[side].find((s) => s.id === e.port),
        "Missing " + side + " port",
      );
      if (socket.signal !== "list<$R>") return socket;
      const known = finished.get(n);
      if (known) return known;
      if (finishing.has(n)) throw Error("Circular connection");
      finishing.add(n);
      const wire = g.cables.find(
        (c) => c.to.node === n.id && c.to.port === "return",
      );
      const item = wire
        ? port(g, wire.from, "outputs")
        : need(
            info.outputs.find((p) => p.id === "send"),
            "Missing Send",
          );
      const result = resultType(socket, item);
      finishing.delete(n);
      finished.set(n, result);
      return result;
    }
    function displayed(g: Scene, n: Block): Spec {
      const info = instance(g, n);
      if (!info.inputs.some((p) => p.signal === "$R")) return info;
      return {
        ...info,
        outputs: info.outputs.map((p) =>
          port(g, { node: n.id, port: p.id }, "outputs"),
        ),
      };
    }
    function available(g: Scene, input: Endpoint) {
      if (
        g === doc.root &&
        doc.interface &&
        [...doc.interface.inputs, ...doc.interface.parameters].some((b) =>
          same(b.target, input),
        )
      )
        return false;
      return !doc.definitions.some(
        (d) => d.graph === g && d.inputs.some((b) => same(b.target, input)),
      );
    }
    function compatible(g: Scene, c: Cable) {
      return (
        available(g, c.to) &&
        matches(port(g, c.from, "outputs"), port(g, c.to, "inputs"))
      );
    }
    // For a prospective node only its socket definition exists.
    function candidates(
      g: Scene,
      origin: Endpoint,
      direction: "input" | "output",
      node: Spec,
    ) {
      node = configured(node);
      if (direction === "input") {
        if (!available(g, origin)) return [];
        const sink = port(g, origin, "inputs");
        return node.outputs.filter((out) => matches(out, sink));
      }
      const source = port(g, origin, "outputs");
      return node.inputs.filter((input) => matches(source, input));
    }
    function values(n: Block): Values {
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
    return { values, spec, instance: displayed, port, compatible, candidates };
  }
  function check(doc: Project) {
    unique(doc.definitions);
    const { spec, instance, compatible } = describe(doc);
    const counts = new Map<string, number>();
    const active = new Set<string>();
    function sizeOf(g: Scene): number {
      unique(g.nodes);
      let count = 0;
      for (const n of g.nodes) {
        if (!Object.hasOwn(catalog, n.type)) {
          if (active.has(n.type)) throw Error("Recursive composition");
          active.add(n.type);
          const size =
            counts.get(n.type) ?? sizeOf(definition(doc, n.type).graph);
          counts.set(n.type, size);
          count += size;
          active.delete(n.type);
        }
        if (++count > 500) throw Error("Limit of 500 expanded nodes exceeded");
      }
      return count;
    }
    // Bound expansion before inspecting any per-instance socket types.
    sizeOf(doc.root);
    for (const d of doc.definitions)
      if (!counts.has(d.id)) counts.set(d.id, sizeOf(d.graph));
    function validate(g: Scene) {
      unique([...g.nodes, ...(g.annotations ?? [])]);
      const assigned = new Set<string>();
      for (const a of g.annotations ?? [])
        if (a.kind === "frame")
          for (const id of a.members) {
            find(g, id);
            if (assigned.has(id))
              throw Error("A node can belong to only one frame");
            assigned.add(id);
          }
      const loops = new Set<string>();
      const edges = new Map<string, string[]>();
      function connect(a: string, b: string) {
        const next = edges.get(a) ?? [];
        next.push(b);
        edges.set(a, next);
      }
      for (const n of g.nodes) {
        const s = instance(g, n);
        if (s.inputs.some((p) => p.signal === "$R")) {
          loops.add(n.id);
          connect(n.id, n.id + "#done");
        }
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
        if (!compatible(g, c)) throw Error("Incompatible or exposed input");
        const key = c.to.node + "." + c.to.port;
        if (used.has(key)) throw Error("Input already connected");
        used.add(key);
        const { from, to } = c;
        const link = loopLink(c, loops);
        connect(
          link.completion ? from.node + "#done" : from.node,
          link.feedback ? to.node + "#done" : to.node,
        );
      }
      // Composition boundaries are opaque to editing, so reject cycles at this level too.
      const seen = new Set<string>(),
        stack = new Set<string>();
      function visit(k: string) {
        if (stack.has(k)) throw Error("Circular connection");
        if (seen.has(k)) return;
        stack.add(k);
        for (const child of edges.get(k) ?? []) visit(child);
        stack.delete(k);
        seen.add(k);
      }
      for (const n of g.nodes) visit(n.id);
    }
    for (const d of doc.definitions) {
      if (Object.hasOwn(catalog, d.id)) throw Error("Reserved node type");
      for (const list of [d.inputs, d.outputs, d.parameters]) {
        unique(list);
        unique(list.map((b) => ({ id: b.target.node + "." + b.target.port })));
      }
      spec(d.id);
      validate(d.graph);
    }
    validate(doc.root);
    if (doc.interface) {
      const { inputs, parameters, outputs } = doc.interface;
      for (const list of [[...inputs, ...parameters], outputs]) {
        unique(list);
        unique(list.map((b) => ({ id: b.target.node + "." + b.target.port })));
        for (const b of list)
          if (!/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(b.id))
            throw Error(
              "Use a public name starting with a letter, followed by letters, digits or underscores.",
            );
      }
      for (const side of ["inputs", "outputs", "parameters"] as const) {
        for (const b of doc.interface[side]) {
          const s = instance(doc.root, find(doc.root, b.target.node));
          if (
            side === "outputs" &&
            s.outputs.some((p) => p.id === b.target.port && p.errorPort)
          )
            throw Error(
              "Route onError through a handler before publishing a result",
            );
          if (
            side === "inputs" &&
            s.inputs.some((p) => p.id === b.target.port && p.signal === "$R")
          )
            throw Error("Return belongs inside the loop");
          const exists =
            side === "parameters"
              ? s.controls.some((c) => c.key === b.target.port)
              : s[side].some((p) => p.id === b.target.port);
          if (!exists)
            throw Error("Remove the workflow binding for " + b.id + " first.");
        }
      }
    }
    return doc;
  }
  function parse(raw: unknown) {
    const result = document.safeParse(raw);
    if (!result.success)
      throw Error(
        "Invalid workflow at " + result.error.issues[0]?.path.join("."),
      );
    if (
      new TextEncoder().encode(JSON.stringify(result.data)).byteLength >
      workflowBytes
    )
      throw Error("Workflow exceeds 256 KiB");
    return check(result.data);
  }
  function compile(doc: Project) {
    check(doc);
    let g = doc.root;
    let item: Block | undefined;
    while ((item = g.nodes.find((n) => !Object.hasOwn(catalog, n.type)))) {
      const d = definition(doc, item.type);
      const prefix = item.id + "/";
      g = expand(
        g,
        item.id,
        instantiate(d, item),
        d,
        (n) => prefix + n.id,
      ).graph;
    }
    return g;
  }

  return { catalog, describe, check, parse, compile };
}
export function rebind(list: Binding[], change: (e: Endpoint) => Endpoint) {
  return list.map((b) => ({ ...b, target: change(b.target) }));
}
