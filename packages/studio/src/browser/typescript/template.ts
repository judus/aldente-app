import { maxSource } from "./schema.js";

export async function readSource(file: File) {
  if (!/\.ts$/i.test(file.name) || !file.size || file.size > maxSource)
    throw Error("Choose a non-empty .ts file up to 128 KiB.");
  const source = new TextDecoder("utf-8", { fatal: true }).decode(
    await file.arrayBuffer(),
  );
  return { name: file.name.slice(0, -3), revision: null, source };
}
export function template(name: string, starter: string) {
  const words = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  const id = words.toLowerCase().replaceAll(" ", "_") + "_v1";
  const transform = starter === "transform";
  const rich = starter === "controls";
  const text = `{ kind: "text", key: "text", label: "Text", connectable: true,
          initial: "Hello AlDente", maxLength: 4096 }`;
  const controls = rich
    ? `[
        ${text},
        { kind: "dropdown", key: "mode", label: "Case", connectable: false,
          options: [{ value: "keep", label: "Original" }, { value: "upper", label: "Uppercase" }],
          initial: "keep" },
        { kind: "slider", key: "copies", label: "Copies", connectable: false,
          min: 1, max: 5, step: 1, numeric: "int", initial: 2 },
        { kind: "knob", key: "spaces", label: "Spacing", connectable: false,
          min: 0, max: 8, step: 1, numeric: "int", initial: 1 },
    ],
    layout: [
        { kind: "field", key: "text" },
        { kind: "group", label: "Format", collapsed: false, children: [
            { kind: "field", key: "mode" },
            { kind: "row", children: [
                { kind: "field", key: "copies" },
                { kind: "field", key: "spaces" },
            ] },
        ] },
    ]`
    : transform
      ? "[]"
      : `[
        ${text},
    ]`;
  const body = rich
    ? `const value = ctx.getString("mode") === "upper" ? text.toUpperCase() : text;
    const gap = " ".repeat(ctx.getInt("spaces"));
    const result = Array(ctx.getInt("copies")).fill(value).join(gap);
    return { result, length: result.length };`
    : transform
      ? "return { result: text.toUpperCase() };"
      : "return { result: text };";
  return {
    name: id,
    revision: null,
    source: `export const schema: NodeSchema = {
    id: "${id}",
    title: "${words}",
    category: "Custom",
    inputs: ${transform ? '[{ id: "text", label: "Text", signal: "string" }]' : "[]"},
    controls: ${controls},
    outputs: [
        { id: "result", label: "Result", signal: "string" },${rich ? '\n        { id: "length", label: "Length", signal: "int" },' : ""}
    ],
};

export function execute(ctx: ExecutionContext): Outputs {
    const text = ctx.getString("text");
    ${body}
}
`,
  };
}
