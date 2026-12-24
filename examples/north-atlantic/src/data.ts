import type { Control, Socket, Spec } from "@maduser/aldente/graph";

const port = (id: string, label: string, signal = "string"): Socket => ({
  id,
  label,
  signal,
});
const result = (signal = "string") => port("result", "Result", signal);
const text = (key: string, label: string, initial: string): Control => ({
  kind: "line",
  key,
  label,
  initial,
  maxLength: 256,
  connectable: true,
});
const integer = (key: string, label: string, initial: number): Control => ({
  kind: "integer",
  key,
  label,
  initial,
  min: -100000,
  max: 100000,
  connectable: true,
});

function node(
  title: string,
  category: string,
  inputs: Socket[],
  outputs: Socket[],
  controls: Control[] = [],
): Spec {
  return { title, category, inputs, outputs, controls };
}
export const dataNodes: Record<string, Spec> = {
  change_case: node(
    "Case selector",
    "Text",
    [port("text", "Text")],
    [result()],
    [
      {
        key: "mode",
        label: "Case",
        kind: "cycle",
        initial: "Upper",
        options: ["Upper", "Lower"],
      },
    ],
  ),
  join_text: node(
    "Join text fields",
    "Text",
    [port("first", "First"), port("second", "Second")],
    [result()],
    [
      text("first", "First", ""),
      text("second", "Second", ""),
      {
        kind: "line",
        key: "separator",
        label: "Separator",
        maxLength: 64,
        initial: " ",
      },
    ],
  ),
  integer: node(
    "Bounded integer",
    "Numbers",
    [],
    [result("int")],
    [{ ...integer("number", "Value", 5), connectable: false }],
  ),
  math: node(
    "Math",
    "Numbers",
    [port("a", "A", "int"), port("b", "B", "int")],
    [result("int")],
    [
      integer("a", "A", 1),
      {
        kind: "cycle",
        key: "operator",
        label: "Operation",
        options: ["Add", "Subtract", "Multiply"],
        initial: "Multiply",
      },
      integer("b", "B", 2),
    ],
  ),
  format_number: node(
    "Number to text",
    "Numbers",
    [port("number", "Number", "int")],
    [result()],
  ),
  compare: node(
    "Greater than",
    "Logic",
    [port("a", "Value", "int"), port("b", "Threshold", "int")],
    [result("bool")],
    [integer("a", "Value", 0), integer("b", "Threshold", 10)],
  ),
  equals: node(
    "Text equals",
    "Logic",
    [port("text", "Text"), port("match", "Match")],
    [result("bool")],
    [text("match", "Match", "Sea")],
  ),
  select: node(
    "Select text",
    "Logic",
    [
      port("condition", "Condition", "bool"),
      port("yes", "If true"),
      port("no", "If false"),
    ],
    [result()],
    [text("yes", "If true", "Sand"), text("no", "If false", "Sea")],
  ),
  decode_list: node(
    "Decode string list",
    "Collections",
    [port("json", "JSON")],
    [result("list<string>")],
    [
      {
        key: "json",
        label: "JSON string array",
        kind: "text",
        initial: '["North", "Sea"]',
        maxLength: 8192,
        connectable: true,
      },
    ],
  ),
  encode_list: node(
    "Encode list",
    "Collections",
    [port("items", "Items", "list<$T>")],
    [result()],
    [{ key: "pretty", label: "Pretty print", kind: "toggle", initial: true }],
  ),
};
