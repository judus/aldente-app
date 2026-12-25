import type { Spec, Socket } from "./catalog.js";
import type { Block } from "./schema.js";

export function configured(base: Spec, node?: Block): Spec {
  const { routing } = base;
  const rows = node?.routes ?? routing?.rows;
  if (node?.onError && !base.error)
    throw Error("This node has no error socket");
  if (rows && !routing) throw Error("Unexpected routes");
  const inputs = [...base.inputs];
  const outputs = [...base.outputs];
  if (rows && routing) {
    const { kind } = routing;
    if (kind === "inputs" && rows.length < 2)
      throw Error("Keep at least two inputs.");
    const ids = new Set<string>();
    const keys = new Set<string>();
    const cases: Socket[] = [];
    for (const { id, label, value } of rows) {
      const key = kind === "cases" ? value : label;
      if (ids.has(id) || keys.has(key))
        throw Error("Duplicate route or lookup key.");
      ids.add(id);
      keys.add(key);
      const socket = { id, label, signal: "$T" };
      if (kind === "inputs") {
        if (
          value !== "" ||
          inputs.some((p) => p.id === id) ||
          base.controls.some((c) => c.key === id)
        )
          throw Error("Invalid input route");
        inputs.push(socket);
      }
      if (kind === "cases") {
        if (id === "onError" || outputs.some((p) => p.id === id))
          throw Error("Reserved case");
        cases.push({ ...socket, conditional: true, group: "case" });
      }
    }
    outputs.unshift(...cases);
  }
  if (node?.onError && base.error)
    outputs.push({ ...base.error, errorPort: true });
  return { ...base, inputs, outputs };
}

function targets(p: Socket) {
  return p.assignableTo ?? [p.signal];
}
const list = (signal: string) =>
  signal.startsWith("list<") && signal.endsWith(">");
const genericList = (signal: string) =>
  signal === "sequence<$T>" || signal === "list<$T>";
function mapTypes(socket: Socket, wrap: (t: string) => string) {
  return {
    ...socket,
    signal: wrap(socket.signal),
    assignableTo: targets(socket).map(wrap),
    ancestors: (socket.ancestors ?? []).map(
      ([head, ...rest]): [string, ...string[]] => [
        wrap(head),
        ...rest.map(wrap),
      ],
    ),
  };
}

export function resultType(port: Socket, item: Socket): Socket {
  const { signal, assignableTo, ancestors } = mapTypes(
    item,
    (t) => "list<" + t + ">",
  );
  return {
    ...port,
    signal,
    assignableTo,
    ancestors,
    variable: true,
    ...(item.unresolved ? { unresolved: true as const } : {}),
  };
}

export function matches(output: Socket, input: Socket) {
  return (
    output.unresolved ||
    input.unresolved ||
    input.signal === "$R" ||
    (input.signal === "list<list<$T>>" &&
      output.signal.startsWith("list<list<")) ||
    (output.signal === "list<$R>" && list(input.signal)) ||
    (genericList(input.signal) && list(output.signal)) ||
    (output.signal === "list<$T>" && list(input.signal)) ||
    output.signal === "$T" ||
    input.signal === "$T" ||
    output.signal === input.signal ||
    targets(output).includes(input.signal) ||
    input.alternatives?.some((t) => targets(output).includes(t)) === true
  );
}

// Resolve $T on entry. A loop resolves $R separately after its body. Composition inputs are resolved
// against their own graph instance before reaching this function.
export function specialize(
  spec: Spec,
  node: Block,
  source: (port: string) => Socket | undefined,
): Spec {
  const generic = spec.inputs.filter((p) => p.signal.includes("$T"));
  if (!generic.length) {
    if (node.asType) throw Error("Unexpected type override");
    return spec;
  }
  const sources: Socket[] = [];
  let unresolved = false;
  for (const input of generic) {
    const ref = source(input.id);
    if (ref?.unresolved) {
      unresolved = true;
      continue;
    }
    if (!ref || ref.signal.includes("$T")) continue;
    if (input.signal === "list<list<$T>>") {
      if (!ref.signal.startsWith("list<list<"))
        throw Error("Incompatible nested collection");
      sources.push(mapTypes(ref, (name) => name.slice(10, -2)));
    } else if (genericList(input.signal) && list(ref.signal)) {
      sources.push(mapTypes(ref, (name) => name.slice(5, -1)));
    } else sources.push(ref);
  }
  const first = sources[0];
  const common = first
    ? targets(first).filter((type) =>
        sources.every((s) => targets(s).includes(type)),
      )
    : [];
  if (first && !common.length) throw Error("No common input type");
  const typeOptions = first ? common : ["string", "int", "float", "bool"];
  // A missing producer may be the only source of an explicit interface type.
  // Preserve that choice without assuming its assignability.
  if (!first && unresolved && node.asType && !typeOptions.includes(node.asType))
    typeOptions.push(node.asType);
  if (node.asType && !typeOptions.includes(node.asType))
    throw Error("Invalid explicit socket type");
  const ancestors = first?.ancestors ?? [];
  function targetTypes(type: string) {
    const source = sources.find((p) => p.signal === type);
    return source
      ? targets(source)
      : (ancestors.find((row) => row[0] === type) ?? [type]);
  }
  const signal =
    node.asType ??
    common.find((candidate) =>
      common.every((t) => targetTypes(candidate).includes(t)),
    );
  const assignableTo = signal ? targetTypes(signal) : ["$T"];
  function bind(port: Socket): Socket {
    if (!port.signal.includes("$T")) return port;
    if (port.signal === "sequence<$T>") return { ...port, variable: true };
    if (!first && unresolved)
      return { ...port, variable: true, unresolved: true };
    const resolved: Socket = {
      ...port,
      variable: true,
      signal: signal ?? "$T",
      assignableTo,
      ancestors: ancestors.filter(
        ([name]) => name !== signal && assignableTo.includes(name),
      ),
    };
    if (port.signal === "list<list<$T>>")
      return mapTypes(resolved, (t) => "list<list<" + t + ">>");
    return port.signal === "list<$T>"
      ? mapTypes(resolved, (t) => `list<${t}>`)
      : resolved;
  }
  return {
    ...spec,
    inputs: spec.inputs.map((p) =>
      p.signal === "$T" && !node.asType && !source(p.id)
        ? { ...bind(p), alternatives: typeOptions }
        : bind(p),
    ),
    outputs: spec.outputs.map(bind),
    ...(generic.some((p) => p.signal === "$T") ? { typeOptions } : {}),
  };
}
