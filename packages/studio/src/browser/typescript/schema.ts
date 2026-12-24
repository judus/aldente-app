import { z } from "zod";
import {
  accepts,
  type Control,
  type Layout,
  type Spec,
} from "@maduser/aldente/graph";
import { builtins } from "@maduser/aldente/runtime";
import { control, layout, nodeType } from "../../host/nodeSchemas.js";

export const maxSource = 128 * 1024;
const key = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_]{0,63}$/)
  .refine((k) => !(k in Object.prototype) && k !== "onError", "Reserved name");
const label = z.string().trim().min(1).max(80);
const port = z.strictObject({
  id: key,
  label,
  signal: z
    .string()
    .regex(
      /^(?:(?:string|bool|int|float)|list<(?:string|bool|int|float)>)$/,
      "Use string, bool, int, float or a list of those types",
    ),
});
const descriptor = z.strictObject({
  id: nodeType,
  title: label,
  category: label,
  inputs: z.array(port).max(128),
  outputs: z.array(port).max(128),
  controls: z.array(control).max(128),
  layout: z.array(layout).optional(),
});
export const installed = z
  .strictObject({
    name: nodeType,
    source: z.string().min(1).max(maxSource),
    revision: z.uuid(),
    schema: descriptor,
    code: z
      .string()
      .min(1)
      .max(4 * maxSource),
  })
  .refine(
    (n) => n.name === n.schema.id,
    "Stored node ID does not match the schema",
  );
export type Installed = z.infer<typeof installed>;

function signal(c: Control) {
  switch (c.kind) {
    case "slider":
    case "knob":
    case "number":
      return c.numeric;
    case "toggle":
      return "bool";
    default:
      return "string";
  }
}
function unique(keys: string[], what: string) {
  if (new Set(keys).size !== keys.length) throw Error("Duplicate " + what);
}
export function describeNode(schema: Installed["schema"]): Spec {
  const { inputs, outputs, controls, title, category, layout } = schema;
  const ports = [...inputs];
  const keys = controls.map((c) => c.key);
  unique([...inputs.map((p) => p.id), ...keys], "input or control name");
  unique(
    outputs.map((p) => p.id),
    "output name",
  );
  for (const c of controls) {
    if (!key.safeParse(c.key).success)
      throw Error("Invalid control name " + c.key);
    if (!accepts(c, c.initial)) throw Error("Invalid default for " + c.key);
    if (
      "numeric" in c &&
      (c.max <= c.min ||
        (c.numeric === "int" &&
          ![c.min, c.max, c.step].every(Number.isSafeInteger)))
    )
      throw Error("Invalid numeric range for " + c.key);
    if (c.kind === "dropdown")
      unique(
        c.options.map((o) => o.value),
        "option in " + c.key,
      );
    if (c.connectable)
      ports.push({ id: c.key, label: c.label, signal: signal(c) });
  }
  if (layout) {
    const seen: string[] = [];
    function visit(items: Layout[]) {
      for (const item of items) {
        if (item.kind === "field") seen.push(item.key);
        else if ("children" in item) visit(item.children);
      }
    }
    visit(layout);
    unique(seen, "field in layout");
    if (keys.length !== seen.length || keys.some((k) => !seen.includes(k)))
      throw Error("Include each control exactly once in the layout.");
  }
  return {
    title,
    category,
    inputs: ports,
    outputs,
    controls,
    ...(layout ? { layout } : {}),
    error: builtins.text_v1.error,
  };
}

export function readSchema(raw: unknown) {
  const result = descriptor.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    if (issue?.path[0] === "id")
      throw Error(
        "Use a stable lowercase ID with a version suffix, such as word_count_v1.",
      );
    if (!issue) throw result.error;
    throw Error("schema." + issue.path.join(".") + " · " + issue.message);
  }
  return result.data;
}
