import {
  builtins,
  type NodeDefinition,
  type Signals,
  encode,
} from "@maduser/aldente/runtime";
import {
  type Scene,
  type Block,
  graphEngine,
  find,
  type Project,
  type Values,
} from "@maduser/aldente/graph";
import { catalog, type Signal } from "./catalog.js";
export { catalog, schemes } from "./catalog.js";

const engine = graphEngine({ ...catalog, ...builtins });
export const { parse } = engine;

export type Poster = Partial<Record<Signal, Values>>;
export function execute(doc: Project, all = engine) {
  return artwork(all.compile(doc), all.describe(doc).values);
}
function artwork(g: Scene, values: (n: Block) => Values) {
  return g.nodes
    .filter((n) => n.type === "print")
    .map((n) => {
      const poster: Poster = {};
      for (const c of g.cables)
        if (c.to.node === n.id) {
          const source = find(g, c.from.node);
          poster[source.type as Signal] = values(source);
        }
      return { id: n.id, poster };
    });
}
const layer =
  (key: string): NodeDefinition["execute"] =>
  (c) => ({ [key]: c.values });
const actions: Record<string, NodeDefinition["execute"]> = {
  text: layer("text"),
  palette: layer("palette"),
  waves: layer("waves"),
  print: async (c) => {
    await c.emit({ kind: "display", id: c.id, value: c.values });
    return {};
  },
  change_case: (c) => ({
    result:
      c.getString("mode") === "Upper"
        ? c.getString("text").toUpperCase()
        : c.getString("text").toLowerCase(),
  }),
  integer: (c) => ({ result: c.getInt("number") }),
  format_number: (c) => ({ result: String(c.getInt("number")) }),
  join_text: (c) => ({
    result:
      c.getString("first") + c.getString("separator") + c.getString("second"),
  }),
  math: (c) => {
    const a = c.getInt("a"),
      b = c.getInt("b"),
      op = c.getString("operator");
    return { result: op === "Add" ? a + b : op === "Subtract" ? a - b : a * b };
  },
  compare: (c) => ({ result: c.getInt("a") > c.getInt("b") }),
  equals: (c) => ({ result: c.getString("text") === c.getString("match") }),
  select: (c) => ({
    result: c.getString(c.getBool("condition") ? "yes" : "no"),
  }),
  decode_list: (c) => {
    const items: unknown = JSON.parse(c.getString("json"));
    if (
      !Array.isArray(items) ||
      items.length > 500 ||
      !items.every((x) => typeof x === "string")
    )
      throw Error("Use a JSON array with up to 500 strings");
    return { result: items };
  },
  encode_list: (c) => ({
    result: encode(c.getList("items"), c.getBool("pretty")),
  }),
};
export const posterNodes: Record<string, NodeDefinition> = Object.fromEntries(
  Object.entries(catalog).map(([id, schema]) => {
    const execute = actions[id];
    if (!execute) throw Error("Missing example handler " + id);
    return [id, { schema, execute }];
  }),
);
export const posterSignals: Signals = Object.fromEntries(
  Object.keys({ text: 1, palette: 1, waves: 1 }).map((key) => [
    key,
    (v: unknown) =>
      !!v &&
      typeof v === "object" &&
      Object.hasOwn(
        v,
        key === "text" ? "title" : key === "palette" ? "scheme" : "height",
      ),
  ]),
);
