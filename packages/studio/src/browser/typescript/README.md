# TypeScript nodes in browser Studio

Open **Node library → New TypeScript node**. Name it, pick a starter, then choose **Open editor**. The starters cover a connectable text value, a text transform, and a group of controls with two outputs. Press Ctrl + Space for completions. Save with Ctrl / ⌘ S, then choose **Add to workflow**.

Use the upload button next to **New TypeScript node** to review a local file. **Install node** is an explicit action. Only install trusted code. The worker runs with access to this site's browser storage. Running untrusted code can damage other workflows. The execution timeout is a responsiveness limit.

## A complete node

Save this file as `reverse_words_v1.ts`. Connect **Result** to **Output Text** and press **Run**.

```ts
export const schema: NodeSchema = {
  id: "reverse_words_v1",
  title: "Reverse Words",
  category: "Custom",
  inputs: [],
  controls: [
    {
      kind: "line",
      key: "text",
      label: "Text",
      initial: "North Atlantic",
      maxLength: 256,
      connectable: true,
    },
  ],
  outputs: [{ id: "result", label: "Result", signal: "string" }],
};

export function execute(ctx: ExecutionContext): Outputs {
  return { result: ctx.getString("text").split(" ").reverse().join(" ") };
}
```

- Use a self-contained UTF-8 TypeScript file up to 128 KiB. The editor supplies [the node types](sdk.d.ts) and ECMAScript 2023 declarations locally. External imports are unsupported.
- Export a literal `schema` with a stable lowercase ID ending in a positive version like `_v1`. Write data as literals so Studio can inspect the definition without evaluating source. Inputs are required sockets. A connectable control supplies its own socket with the same key. Inputs and controls share one namespace.
- Signals are `string`, `int`, `float`, `bool` and lists such as `list<string>`. Numbers follow the TypeScript runtime's precision rules. Use text, line, toggle, color, dropdown, slider, knob and number controls. Omit layout for automatic stacking, or place each field exactly once in rows and groups.
- Export a function named `execute`. Read wired values and fields through the same context. Return a named value for every declared output. Async functions return `Promise<Outputs>`. Throw an error to use the regular onError routing. Use `ctx.emit` for explicit text output or log events.
- Right-click the node and choose **Edit TypeScript source**. A save replaces that node for future runs across workflows. Studio checks the new schema against stored workflows, drafts and library releases. Use a new ID for a breaking change.

## Storage and execution

**Export .ts** downloads the editor buffer, including unsaved edits. Export each custom node alongside the workflow JSON. Import the source files first in another profile, then open the workflow. A file with an existing ID cannot overwrite it on import. Open the installed source to edit it instead.

The [language service](compiler.worker.ts) checks and emits code in a dedicated worker. The [library](library.ts) registers the compiled schema after [IndexedDB](../../storage/browserStorage.ts) commits the source, schema, JavaScript and revision together. Studio restores schemas before opening workflows. A separate [run worker](../worker.ts) loads a node's module only when execution reaches that type. A module instance is shared by occurrences of that type in one run. Each run starts fresh.
