import type {
  Control,
  Socket,
  Spec,
  Scene,
  Block,
  Values,
} from "@maduser/aldente/graph";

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
  message: node(
    "Text",
    "Text",
    [],
    [result()],
    [
      {
        key: "text",
        label: "Message",
        kind: "text",
        initial: "North Atlantic",
        maxLength: 4096,
      },
    ],
  ),
  change_case: node(
    "Change case",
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
    "Join text",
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
  length: node("Text length", "Text", [port("text", "Text")], [result("int")]),
  output_text: node("Output text", "Text", [port("text", "Text")], []),
  integer: node(
    "Integer",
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
    "Select",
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
    "JSON decode",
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
    "JSON encode",
    "Collections",
    [port("items", "Items", "list<$T>")],
    [result()],
    [{ key: "pretty", label: "Pretty print", kind: "toggle", initial: true }],
  ),
  for_each_v1: {
    ...node(
      "For Each",
      "Loops",
      [
        port("collection", "Collection", "list<$T>"),
        port("return", "Return", "$R"),
      ],
      [
        port("results", "Results", "list<$R>"),
        port("resultCount", "Result count", "int"),
        port("send", "Send", "$T"),
        port("index", "Index", "int"),
        port("count", "Count", "int"),
      ],
    ),
    bottomPorts: ["send", "return", "count", "index"],
  },
};

type Value = string | boolean | number | Values | Value[];
type Scope = {
  cache: Map<string, Value>;
  items: Map<string, { send: Value; index: number; count: number }>;
};
export function evaluate(graph: Scene, values: (n: Block) => Values) {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const incoming = new Map(
    graph.cables.map((c) => [c.to.node + "." + c.to.port, c.from]),
  );
  let remaining = 20000,
    bytes = 2_000_000;

  function read(id: string, output: string, scope: Scope): Value {
    const key = id + "." + output;
    const cached = scope.cache.get(key);
    if (cached !== undefined) return cached;
    const n = nodes.get(id);
    if (!n) throw Error("Unknown node");
    if (--remaining < 0)
      throw Error("This demo allows 20,000 evaluation steps per run.");
    const type = n.type;
    const v = values(n);
    function input(name: string): Value {
      const from = incoming.get(id + "." + name);
      if (from) return read(from.node, from.port, scope);
      const value = v[name];
      if (value === undefined)
        throw Error(
          "Connect the " + name + " input on " + dataNodes[type]?.title + ".",
        );
      return value;
    }
    function compute(): Value {
      switch (type) {
        case "text":
        case "waves":
        case "palette":
          return v;
        case "message":
          return input("text");
        case "integer":
          return input("number");
        case "format_number":
          return String(input("number"));
        case "change_case":
          return v.mode === "Upper"
            ? String(input("text")).toUpperCase()
            : String(input("text")).toLowerCase();
        case "length":
          return Array.from(String(input("text"))).length;
        case "join_text":
          return [input("first"), input("second")].join(String(v.separator));
        case "math": {
          const a = Number(input("a")),
            b = Number(input("b"));
          const x =
            v.operator === "Add"
              ? a + b
              : v.operator === "Subtract"
                ? a - b
                : a * b;
          if (!Number.isSafeInteger(x))
            throw Error("Math result exceeds the safe integer range.");
          return x;
        }
        case "compare":
          return Number(input("a")) > Number(input("b"));
        case "equals":
          return input("text") === input("match");
        case "select":
          return input(input("condition") ? "yes" : "no");
        case "decode_list": {
          const items: unknown = JSON.parse(String(input("json")));
          if (
            !Array.isArray(items) ||
            items.length > 500 ||
            !items.every((x) => typeof x === "string")
          )
            throw Error("JSON decode expects an array of up to 500 strings.");
          return items;
        }
        case "encode_list":
          return JSON.stringify(input("items"), null, v.pretty ? 2 : 0);
        case "output_text":
          return input("text");
        case "for_each_v1": {
          if (output === "send" || output === "index" || output === "count") {
            const item = scope.items.get(id);
            if (!item)
              throw Error(
                "Connect the loop body to Return. Use Results outside For Each.",
              );
            return item[output];
          }
          if (output === "resultCount") {
            const results = read(id, "results", scope);
            if (!Array.isArray(results)) throw Error("Expected a collection.");
            return results.length;
          }
          const list = input("collection");
          if (!Array.isArray(list)) throw Error("Expected a collection.");
          const wire = incoming.get(id + ".return");
          if (!wire) throw Error("Connect the loop body to Return.");
          return list.map((send, index) => {
            const items = new Map(scope.items).set(id, {
              send,
              index,
              count: list.length,
            });
            return read(wire.node, wire.port, { items, cache: new Map() });
          });
        }
      }
      throw Error("Unsupported browser node.");
    }
    const value = compute();
    // Bound repeated strings and nested lists before they can expand exponentially.
    bytes -= JSON.stringify(value).length;
    if (bytes < 0)
      throw Error("This run exceeds the browser demo's output budget.");
    scope.cache.set(key, value);
    return value;
  }
  const root: Scope = { items: new Map(), cache: new Map() };
  return graph.nodes
    .filter((n) => n.type === "output_text")
    .map((n) => ({
      id: n.id,
      title: n.title ?? "Output text",
      value: String(read(n.id, "text", root)),
    }));
}
