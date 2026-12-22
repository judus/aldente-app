import {
  expand,
  same,
  target,
  type Binding,
  type Endpoint,
  type Cable,
} from "@werft/graph-web/compositions";
import { type Spec, type Control, type Socket } from "./catalog.js";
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
  type Project,
  type Scene,
  type Block,
  type Values,
  type Definition,
} from "./schema.js";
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
      return typeof v === "string" && v.length <= 120;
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
        category: "Compositions",
        inputs: ports("inputs"),
        outputs: ports("outputs"),
        controls,
      };
      visiting.delete(type);
      specs.set(type, result);
      return result;
    }
    function instance(_g: Scene, n: Block): Spec {
      const base = spec(n.type);
      if (!n.onError) return base;
      if (!base.error) throw Error("This node has no error socket");
      return { ...base, outputs: [...base.outputs, base.error] };
    }
    function port(g: Scene, e: Endpoint, side: "inputs" | "outputs") {
      return need(
        instance(g, find(g, e.node))[side].find((s) => s.id === e.port),
        "Missing " + side + " port",
      );
    }
    function matches(output: Socket, input: Socket) {
      return (
        output.signal === input.signal ||
        output.assignableTo?.includes(input.signal) === true
      );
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
      if (direction === "input") {
        if (!available(g, origin)) return [];
        const sink = port(g, origin, "inputs");
        return node.outputs.filter((out) => matches(out, sink));
      }
      const source = port(g, origin, "outputs");
      return node.inputs.filter((input) => matches(source, input));
    }
    return { spec, instance, port, compatible, candidates };
  }
  function check(doc: Project) {
    unique(doc.definitions);
    const { spec, instance, compatible } = describe(doc);
    const counts = new Map<string, number>();
    const active = new Set<string>();
    function validate(g: Scene): number {
      unique(g.nodes);
      let count = 0;
      for (const n of g.nodes) {
        const s = instance(g, n);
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
        if (!compatible(g, c)) throw Error("Incompatible or exposed input");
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
  function values(doc: Project, n: Block): Values {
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

  return { catalog, describe, check, parse, values, compile };
}
export function rebind(list: Binding[], change: (e: Endpoint) => Endpoint) {
  return list.map((b) => ({ ...b, target: change(b.target) }));
}
