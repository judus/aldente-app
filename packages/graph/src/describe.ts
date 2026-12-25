import { missingNodes, placeholder } from "./missing.js";
import { configured, specialize, matches, resultType } from "./instance.js";
import {
  same,
  target,
  type Endpoint,
  type Cable,
} from "@maduser/aldente-app/compositions";
import type { Socket, Spec } from "./catalog.js";
import type { Project, Scene, Block, Values, Definition } from "./schema.js";
import { definition, find, instantiate, need } from "./document.js";
export function describeGraph(
  catalog: Readonly<Record<string, Spec>>,
  doc: Project,
  mode: "strict" | "editing",
) {
  const missing =
    mode === "editing" ? missingNodes(catalog, doc).missing : new Set<string>();
  const owners = new WeakMap<Scene, Definition>();
  for (const d of doc.definitions) owners.set(d.graph, d);

  const specs = new Map(Object.entries(catalog));
  const visiting = new Set<string>();
  function ports(d: Definition, g: Scene, side: "inputs" | "outputs") {
    return d[side].map((b) => {
      const socket = port(g, b.target, side);
      if (socket.signal === "$R") throw Error("Return belongs inside the loop");
      return { ...socket, id: b.id };
    });
  }
  function spec(type: string): Spec {
    const known = specs.get(type);
    if (known) return known;
    if (missing.has(type)) return placeholder(type);
    const d = definition(doc, type);
    if (visiting.has(type)) throw Error("Recursive composition");
    visiting.add(type);
    const unresolvedParameters: string[] = [];
    const controls = d.parameters.flatMap((b) => {
      const n = find(d.graph, b.target.node);
      const child = spec(n.type);
      if (
        missing.has(n.type) ||
        child.unresolvedParameters?.includes(b.target.port)
      ) {
        unresolvedParameters.push(b.id);
        return [];
      }
      const c = need(
        child.controls.find((x) => x.key === b.target.port),
        "Missing parameter",
      );
      return [{ ...c, key: b.id }];
    });
    const result = {
      title: d.name,
      category: "Compositions",
      inputs: ports(d, d.graph, "inputs"),
      outputs: ports(d, d.graph, "outputs"),
      controls,
      ...(unresolvedParameters.length ? { unresolvedParameters } : {}),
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
      if (!ref || (ref.signal === "$T" && !ref.unresolved)) continue;
      const e = target(d.inputs, input.id);
      inputs.set(e.node + "." + e.port, ref);
    }
    if (!inputs.size) return base;
    const child = instantiate(d, n);
    owners.set(child, d);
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
    if (missing.has(n.type)) {
      const result = placeholder(
        n.type,
        n.id,
        g,
        g === doc.root ? doc.interface : owners.get(g),
      );
      instances.set(n, result);
      return result;
    }
    if (resolving.has(n)) throw Error("Circular connection");
    resolving.add(n);
    const base = configured(spec(n.type), n);
    function source(id: string): Socket | undefined {
      const wire = g.cables.find((c) => c.to.node === n.id && c.to.port === id);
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
  return {
    missing,
    values,
    spec,
    instance: displayed,
    port,
    compatible,
    candidates,
  };
}
