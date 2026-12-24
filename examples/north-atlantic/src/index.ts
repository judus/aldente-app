import { z } from "zod";
import {
  accepts,
  graphEngine,
  find,
  type Project,
  type Values,
} from "@maduser/aldente/graph";
import { catalog, type Signal } from "./catalog.js";
export { catalog, schemes } from "./catalog.js";

const engine = graphEngine(catalog);
export const { parse } = engine;
const { compile, describe } = engine;
export type Poster = Partial<Record<Signal, Values>>;
export function execute(doc: Project) {
  const g = compile(doc);
  const { values } = describe(doc);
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
      const spec = catalog[signal];
      if (!spec) throw Error("Unknown signal");
      const { controls } = spec;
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
