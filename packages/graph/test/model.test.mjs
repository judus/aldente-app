import { test } from "node:test";
import assert from "node:assert/strict";
import { accepts, graphEngine } from "../dist/index.js";
function node(id, type, values = {}) {
  return { id, type, values, position: { x: 0, y: 0 } };
}
test("independent catalogs resolve their own ports, defaults and type IDs", () => {
  const engine = graphEngine({
    custom_v1: {
      title: "Text",
      category: "Custom",
      inputs: [],
      outputs: [{ id: "out", signal: "string", label: "Result" }],
      controls: [
        {
          key: "value",
          kind: "line",
          maxLength: 120,
          initial: "hello",
          label: "Value",
        },
      ],
    },
  });
  const input = {
    format: 1,
    definitions: [],
    root: { nodes: [node("node", "custom_v1")], cables: [] },
  };
  const parsed = engine.parse(input);
  assert.deepEqual(engine.describe(parsed).values(parsed.root.nodes[0]), {
    value: "hello",
  });
  const other = graphEngine({});
  assert.throws(() => other.parse(input), /Unknown composition/);
  assert.deepEqual(engine.parse(input), parsed);
});

test("host catalog checks directed assignability and control constraints", () => {
  const output = {
    id: "person",
    label: "Person",
    signal: "App\\Person",
    assignableTo: ["App\\Person", "App\\User"],
  };
  const input = { id: "user", label: "User", signal: "App\\User" };
  const base = {
    category: "Test",
    title: "Test",
    inputs: [],
    outputs: [],
    controls: [],
  };
  const source = {
    ...base,
    outputs: [output],
    controls: [
      {
        kind: "slider",
        key: "scale",
        numeric: "float",
        min: 0,
        max: 1,
        step: 0.1,
        initial: 0.5,
        label: "Scale",
      },
      {
        kind: "dropdown",
        key: "mode",
        options: [{ value: "a", label: "A" }],
        initial: "a",
        label: "Mode",
      },
    ],
  };
  const sink = { ...base, inputs: [input] };
  const engine = graphEngine({ source, sink });
  const data = {
    format: 1,
    definitions: [],
    root: {
      nodes: [
        node("a", "source", { scale: 0.3, mode: "a" }),
        node("b", "sink"),
      ],
      cables: [
        {
          from: { node: "a", port: "person" },
          to: { node: "b", port: "user" },
        },
      ],
    },
  };
  engine.parse(data);
  const api = engine.describe(data);
  assert.equal(
    api.candidates(data.root, data.root.cables[0].from, "output", sink).length,
    1,
  );
  assert.equal(
    api.candidates(data.root, data.root.cables[0].to, "input", source).length,
    1,
  );
  assert.equal(
    api.candidates(data.root, data.root.cables[0].from, "output", {
      ...sink,
      inputs: [{ ...input, signal: "Other" }],
    }).length,
    0,
  );
  for (const values of [{ scale: 0.31 }, { scale: 2 }, { mode: "A" }]) {
    data.root.nodes[0].values = values;
    assert.throws(() => engine.parse(data));
  }
});

test("instances inherit control defaults and expand to isolated addresses", () => {
  const engine = graphEngine({
    format: {
      title: "Format",
      category: "Text",
      inputs: [],
      outputs: [],
      controls: [
        {
          key: "suffix",
          label: "Suffix",
          kind: "text",
          maxLength: 120,
          initial: ".",
        },
      ],
    },
  });
  const raw = {
    format: 1,
    root: {
      nodes: [node("a", "wrapped", { ending: "!" }), node("b", "wrapped")],
      cables: [],
    },
    definitions: [
      {
        id: "wrapped",
        name: "Wrapped",
        graph: { nodes: [node("inner", "format")], cables: [] },
        inputs: [],
        outputs: [],
        parameters: [
          { id: "ending", target: { node: "inner", port: "suffix" } },
        ],
      },
    ],
  };
  const doc = engine.parse(raw);
  const scene = engine.compile(doc);
  assert.deepEqual(
    scene.nodes.map((n) => [n.id, engine.describe(doc).values(n).suffix]),
    [
      ["a/inner", "!"],
      ["b/inner", "."],
    ],
  );
  assert.deepEqual(doc, raw);
  raw.definitions[0].graph.nodes[0].type = "wrapped";
  assert.throws(() => engine.parse(raw), /Recursive composition/);
});

test("case IDs and typed error sockets survive conditional composition expansion", () => {
  const base = {
    title: "Flow",
    category: "Testing",
    controls: [],
    inputs: [],
    outputs: [],
  };
  const port = (id, signal) => ({ id, label: id, signal });
  const rows = [{ id: "paid", label: "Paid", value: "done" }];
  const engine = graphEngine({
    source: {
      ...base,
      outputs: [{ ...port("out", "Person"), assignableTo: ["Person", "User"] }],
      error: port("onError", "NodeError"),
    },
    route: {
      ...base,
      inputs: [port("value", "$T")],
      routing: { kind: "cases", rows },
    },
    sink: { ...base, inputs: [port("user", "User")] },
    handler: { ...base, inputs: [port("failure", "NodeError")] },
  });
  const edge = (node, from, target, to) => ({
    from: { node, port: from },
    to: { node: target, port: to },
  });
  const raw = {
    format: 1,
    definitions: [
      {
        id: "branch",
        name: "Branch",
        graph: { nodes: [node("sw", "route")], cables: [] },
        inputs: [{ id: "item", target: { node: "sw", port: "value" } }],
        outputs: [{ id: "done", target: { node: "sw", port: "paid" } }],
        parameters: [],
      },
    ],
    root: {
      nodes: [
        { ...node("a", "source"), onError: true },
        node("b", "branch"),
        node("c", "sink"),
        node("d", "handler"),
      ],
      cables: [
        edge("a", "out", "b", "item"),
        edge("b", "done", "c", "user"),
        edge("a", "onError", "d", "failure"),
      ],
    },
  };
  const doc = engine.parse(raw);
  const api = engine.describe(doc);
  assert.equal(
    api.port(doc.root, { node: "b", port: "done" }, "outputs").signal,
    "Person",
  );
  const branch = raw.definitions[0];
  branch.graph.nodes.push(node("inner", "route"));
  branch.graph.cables.push(edge("sw", "paid", "inner", "value"));
  branch.outputs[0].target.node = "inner";
  const nested = engine.parse(raw);
  assert.equal(
    engine
      .describe(nested)
      .port(nested.root, { node: "b", port: "done" }, "outputs").signal,
    "Person",
  );
  raw.definitions[0].graph.nodes[0].routes = [{ ...rows[0], label: "Changed" }];
  engine.parse(raw);
  raw.definitions[0].graph.nodes[0].routes.push({ ...rows[0], id: "other" });
  assert.throws(() => engine.parse(raw), /Duplicate route/);
  delete raw.definitions[0].graph.nodes[0].routes;
  raw.interface = {
    inputs: [],
    parameters: [],
    outputs: [{ id: "problem", target: { node: "a", port: "onError" } }],
  };
  assert.throws(() => engine.parse(raw), /Route onError/);
  delete raw.interface;
  delete raw.root.nodes[0].onError;
  assert.throws(() => engine.parse(raw), /Missing outputs port/);
});

test("a common interface preserves its own parent types through a generic merge", () => {
  const spec = {
    title: "Branch",
    category: "Flow",
    controls: [],
    inputs: [],
    outputs: [],
  };
  const output = (signal) => ({ id: "out", label: "Value", signal });
  const source = (type) => ({
    ...spec,
    outputs: [
      {
        ...output(type),
        assignableTo: [type, "User", "Identity"],
        ancestors: [["User", "Identity"], ["Identity"]],
      },
    ],
  });
  const engine = graphEngine({
    person: source("Person"),
    guest: source("Guest"),
    merge: {
      ...spec,
      inputs: ["a", "b"].map((id) => ({ ...output("$T"), id })),
      outputs: [output("$T")],
      error: { ...output("NodeError"), id: "onError" },
    },
    sink: { ...spec, inputs: [{ ...output("Identity"), id: "in" }] },
  });
  const wire = (a, b, port) => ({
    from: { node: a, port: "out" },
    to: { node: b, port },
  });
  const raw = {
    format: 1,
    definitions: [],
    root: {
      nodes: [
        node("a", "person"),
        node("b", "guest"),
        node("m", "merge"),
        node("s", "sink"),
      ],
      cables: [wire("a", "m", "a"), wire("b", "m", "b"), wire("m", "s", "in")],
    },
  };
  for (const asType of [undefined, "User", "Identity"]) {
    if (asType) raw.root.nodes[2].asType = asType;
    const doc = engine.parse(raw);
    assert.equal(
      engine.describe(doc).port(doc.root, { node: "m", port: "out" }, "outputs")
        .signal,
      asType ?? "User",
    );
  }
  raw.root.nodes[2].asType = "Person";
  assert.throws(() => engine.parse(raw), /Invalid explicit socket type/);
});

test("text control limits follow the node schema in UTF-16 units", () => {
  const engine = graphEngine({
    prompt_v1: {
      title: "Prompt",
      category: "Test",
      inputs: [],
      outputs: [],
      controls: [
        {
          key: "value",
          label: "Prompt",
          kind: "text",
          maxLength: 512,
          initial: "",
        },
      ],
    },
  });
  const doc = (value) => ({
    format: 1,
    definitions: [],
    root: { nodes: [node("a", "prompt_v1", { value })], cables: [] },
  });
  const text = "🌊".repeat(256);
  assert.deepEqual(engine.parse(doc(text)), doc(text));
  assert.throws(() => engine.parse(doc(text + "!")));
});

test("geometry is optional, bounded and retained on workflow import", () => {
  const engine = graphEngine({
    n: {
      title: "N",
      category: "Test",
      inputs: [{ id: "input", label: "In", signal: "string" }],
      outputs: [{ id: "out", label: "Out", signal: "string" }],
      controls: [],
    },
  });
  const a = { ...node("a", "n"), size: { width: 350, height: 230 } };
  const edge = {
    from: { node: "a", port: "out" },
    to: { node: "b", port: "input" },
    waypoints: [{ x: 20, y: -150 }],
  };
  const input = {
    format: 1,
    definitions: [],
    root: { nodes: [a, node("b", "n")], cables: [edge] },
  };
  assert.deepEqual(engine.parse(input).root, input.root);
  a.size.height = 0;
  assert.throws(() => engine.parse(input));
  a.size.height = 230;
  edge.waypoints[0].x = -1000001;
  assert.throws(() => engine.parse(input));
});

test("line and hex fields reject invalid workflow values", () => {
  const color = { kind: "color", initial: "#123456" };
  assert.equal(accepts(color, "#FF8800"), true);
  for (const v of ["red", "#12ff", "abcdef", "#FF8800\n", false])
    assert.equal(accepts(color, v), false);
  const line = { kind: "line", maxLength: 4 };
  assert.equal(accepts(line, "1234"), true);
  for (const v of ["a\nb", "a\rb", "12345"])
    assert.equal(accepts(line, v), false);
});

test("collections preserve the element hierarchy through inline and composed loops", () => {
  const socket = (id, signal, extra = {}) => ({
    id,
    signal,
    label: id,
    ...extra,
  });
  const spec = (inputs, outputs) => ({
    category: "Test",
    title: "Test",
    inputs,
    outputs,
    controls: [],
  });
  const engine = graphEngine({
    people: spec(
      [],
      [
        socket("items", "list<Person>", {
          assignableTo: ["list<Person>", "list<User>"],
          ancestors: [["list<User>"]],
        }),
      ],
    ),
    send: spec(
      [
        socket("collection", "sequence<$T>", { alternatives: ["Json"] }),
        socket("return", "$R"),
      ],
      [
        socket("send", "$T"),
        socket("results", "list<$R>"),
        socket("resultCount", "int"),
      ],
    ),
    flat: spec(
      [socket("collection", "list<list<$T>>")],
      [socket("results", "list<$T>")],
    ),
    convert: spec([socket("user", "User")], [socket("names", "list<string>")]),
    users: spec([socket("items", "list<User>")], []),
    raw: spec([], [socket("items", "Json")]),
    text: spec([], [socket("items", "string")]),
  });
  const wire = (a, p, b, q) => ({
    from: { node: a, port: p },
    to: { node: b, port: q },
  });
  const graph = {
    nodes: [node("send", "send")],
    cables: [wire("send", "send", "send", "return")],
  };
  const input = wire("input", "items", "send", "collection");
  const output = wire("send", "results", "users", "items");
  const root = {
    nodes: [node("input", "people"), ...graph.nodes, node("users", "users")],
    cables: [input, ...graph.cables, output],
  };
  const doc = engine.parse({ format: 1, root, definitions: [] });
  assert.equal(
    engine.describe(doc).port(doc.root, input.to, "inputs").variable,
    true,
  );
  assert.equal(
    engine.describe(doc).port(doc.root, output.from, "outputs").signal,
    "list<Person>",
  );
  for (const key of ["results", "resultCount"]) {
    const cyclic = structuredClone(doc);
    cyclic.root.cables.pop();
    cyclic.root.cables[1] = wire("send", key, "send", "return");
    assert.throws(() => engine.parse(cyclic), /Circular/);
  }
  const nested = structuredClone(doc);
  nested.root.nodes.pop();
  nested.root.nodes.push(node("flat", "flat"), node("convert", "convert"));
  nested.root.cables = [
    input,
    wire("send", "results", "flat", "collection"),
    graph.cables[0],
  ];
  assert.throws(() => engine.parse(nested), /Incompatible/);
  nested.root.cables.pop();
  nested.root.cables.push(
    wire("send", "send", "convert", "user"),
    wire("convert", "names", "send", "return"),
  );
  const mapped = engine.parse(nested);
  assert.equal(
    engine.describe(mapped).port(mapped.root, output.from, "outputs").signal,
    "list<list<string>>",
  );
  assert.equal(
    engine
      .describe(mapped)
      .port(mapped.root, { node: "flat", port: "results" }, "outputs").signal,
    "list<string>",
  );
  const definition = {
    id: "process",
    name: "Process",
    graph,
    parameters: [],
    inputs: [{ id: "source", target: input.to }],
    outputs: [{ id: "result", target: output.from }],
  };
  const composed = {
    format: 1,
    definitions: [definition],
    root: {
      nodes: [
        node("input", "people"),
        node("loop", "process"),
        node("users", "users"),
      ],
      cables: [
        wire("input", "items", "loop", "source"),
        wire("loop", "result", "users", "items"),
      ],
    },
  };
  const parsed = engine.parse(composed);
  const ref = { node: "loop", port: "result" };
  assert.equal(
    engine.describe(parsed).port(parsed.root, ref, "outputs").signal,
    "list<Person>",
  );
  composed.root.cables.pop();
  composed.root.nodes[0].type = "raw";
  const json = engine.parse(composed);
  assert.equal(
    engine.describe(json).port(json.root, ref, "outputs").signal,
    "list<Json>",
  );
  composed.root.nodes[0].type = "text";
  assert.throws(() => engine.parse(composed), /Incompatible/);
});

test("one description resolves a scene without enumerating the catalog per card", () => {
  let reads = 0;
  const catalog = new Proxy(
    {
      source: {
        title: "Source",
        category: "Data",
        inputs: [],
        outputs: [],
        controls: [],
      },
    },
    {
      ownKeys(obj) {
        reads++;
        return Reflect.ownKeys(obj);
      },
    },
  );
  const engine = graphEngine(catalog);
  const doc = {
    format: 1,
    definitions: [],
    root: {
      nodes: Array.from({ length: 100 }, (_, i) => node("n" + i, "source")),
      cables: [],
    },
  };
  const view = engine.describe(doc);
  for (const n of doc.root.nodes) {
    view.instance(doc.root, n);
    assert.deepEqual(view.values(n), {});
  }
  assert.equal(reads, 1);
});

test("validate portable presentation independently of type controls", () => {
  const engine = graphEngine({
    source: {
      title: "Source",
      category: "Test",
      inputs: [],
      outputs: [],
      controls: [],
    },
  });
  const a = { ...node("a", "source"), title: "Local", tint: "#ffaa88" };
  const frame = {
    id: "frame",
    kind: "frame",
    members: ["a"],
    tint: "#456abc",
    text: "Group",
    position: { x: 0, y: 0 },
  };
  const doc = {
    format: 1,
    definitions: [],
    root: { nodes: [a], cables: [], annotations: [frame] },
  };
  const parsed = engine.parse(doc);
  assert.deepEqual(parsed.root, doc.root);
  assert.equal(engine.describe(parsed).spec("source").title, "Source");
  for (const invalid of [
    { tint: "red" },
    { title: "  " },
    { title: "two\nlines" },
  ]) {
    assert.throws(() =>
      engine.parse({
        ...doc,
        root: { ...doc.root, nodes: [{ ...a, ...invalid }] },
      }),
    );
  }
  for (const invalid of [
    { members: ["missing"] },
    { members: ["a", "a"] },
    { id: "a" },
  ]) {
    assert.throws(() =>
      engine.parse({
        ...doc,
        root: { ...doc.root, annotations: [{ ...frame, ...invalid }] },
      }),
    );
  }
});
