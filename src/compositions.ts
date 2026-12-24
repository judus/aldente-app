/** Pure structural operations on application-owned data. IDs are local to each graph. */
export type Point = { x: number; y: number };
export type Endpoint = { node: string; port: string };
export type Cable = {
  from: Endpoint;
  to: Endpoint;
  waypoints?: Point[] | undefined;
};
export function translateCable(cable: Cable, delta: Point): Cable {
  if (!cable.waypoints) return cable;
  return {
    ...cable,
    waypoints: cable.waypoints.map(({ x, y }) => ({
      x: x + delta.x,
      y: y + delta.y,
    })),
  };
}
export type Item = { id: string; position: Point };
export type Graph<T extends Item> = { nodes: T[]; cables: Cable[] };
export type Binding = { id: string; target: Endpoint };
export type Boundary = { inputs: Binding[]; outputs: Binding[] };
export const same = (a: Endpoint, b: Endpoint) =>
  a.node === b.node && a.port === b.port;

function expose(list: Binding[], target: Endpoint) {
  let binding = list.find((b) => same(b.target, target));
  if (!binding) {
    binding = { id: "p" + list.length, target };
    list.push(binding);
  }
  return binding.id;
}

/** Extract the induced graph. Only crossing connections create public ports.
 * Specify additional externally referenced endpoints when editing a nested definition. */
export function extract<T extends Item>(
  parent: Graph<T>,
  ids: ReadonlySet<string>,
  instance: T,
  required: Boundary = { inputs: [], outputs: [] },
) {
  const selected = parent.nodes.filter((n) => ids.has(n.id));
  if (
    !selected.length ||
    selected.length !== ids.size ||
    parent.nodes.some((n) => n.id === instance.id)
  )
    throw Error("Invalid selection or instance ID");
  const boundary: Boundary = { inputs: [], outputs: [] };
  const inner: Graph<T> = { nodes: selected, cables: [] };
  const outer: Graph<T> = {
    nodes: [...parent.nodes.filter((n) => !ids.has(n.id)), instance],
    cables: [],
  };
  function lift(e: Endpoint, list: Binding[]) {
    return ids.has(e.node) ? { node: instance.id, port: expose(list, e) } : e;
  }
  for (const c of parent.cables) {
    if (ids.has(c.from.node) && ids.has(c.to.node)) inner.cables.push(c);
    else
      outer.cables.push({
        ...c,
        from: lift(c.from, boundary.outputs),
        to: lift(c.to, boundary.inputs),
      });
  }
  const rebind = (bindings: Binding[], list: Binding[]) =>
    bindings.map((b) => ({ ...b, target: lift(b.target, list) }));
  const updated = {
    inputs: rebind(required.inputs, boundary.inputs),
    outputs: rebind(required.outputs, boundary.outputs),
  };
  return { outer, inner, boundary, updated };
}

export function target(bindings: Binding[], port: string) {
  const found = bindings.find((b) => b.id === port);
  if (!found) throw Error("Missing binding for " + port);
  return found.target;
}

/** Inline one occurrence, giving its children fresh IDs and remapping every crossing edge. */
export function expand<T extends Item>(
  parent: Graph<T>,
  id: string,
  inner: Graph<T>,
  boundary: Boundary,
  allocate: (child: T) => string,
) {
  const item = parent.nodes.find((n) => n.id === id);
  if (!item || !inner.nodes.length)
    throw Error("Missing instance or empty definition");
  const nodes = parent.nodes.filter((n) => n.id !== id);
  const taken = new Set(parent.nodes.map((n) => n.id));
  const names = new Map<string, string>();
  const x = Math.min(...inner.nodes.map((n) => n.position.x)),
    y = Math.min(...inner.nodes.map((n) => n.position.y));
  for (const child of inner.nodes) {
    const fresh = allocate(child);
    if (taken.has(fresh) || names.has(child.id))
      throw Error("Duplicate node identity");
    names.set(child.id, fresh);
    taken.add(fresh);
    nodes.push({
      ...child,
      id: fresh,
      position: {
        x: item.position.x + child.position.x - x,
        y: item.position.y + child.position.y - y,
      },
    });
  }
  function renameNode(id: string) {
    const node = names.get(id);
    if (!node) throw Error("Missing internal endpoint");
    return node;
  }
  function rename(e: Endpoint) {
    return { node: renameNode(e.node), port: e.port };
  }
  const resolve = (e: Endpoint, list: Binding[]) =>
    e.node === id ? rename(target(list, e.port)) : e;
  const cables = parent.cables.map((c) => ({
    ...c,
    from: resolve(c.from, boundary.outputs),
    to: resolve(c.to, boundary.inputs),
  }));
  cables.push(
    ...inner.cables.map((c) => ({
      ...translateCable(c, { x: item.position.x - x, y: item.position.y - y }),
      from: rename(c.from),
      to: rename(c.to),
    })),
  );
  return { graph: { nodes, cables }, resolve, rename, renameNode };
}
