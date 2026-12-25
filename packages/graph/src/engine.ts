import { expand } from "@maduser/aldente-app/compositions";
import type { Spec } from "./catalog.js";
import { document, workflowBytes, type Project, type Block } from "./schema.js";
import { definition, instantiate } from "./document.js";
import { describeGraph } from "./describe.js";
import { validateGraph } from "./validation.js";

export function graphEngine(
  catalog: Readonly<Record<string, Spec>>,
  mode: "strict" | "editing" = "strict",
) {
  const describe = (doc: Project) => describeGraph(catalog, doc, mode);
  const check = (doc: Project) => validateGraph(catalog, doc, mode);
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
    validateGraph(catalog, doc, "strict");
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
