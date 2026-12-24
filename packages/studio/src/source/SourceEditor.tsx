import { download } from "../shared/download.js";
import type { NodeLibrary } from "../browser/typescript/library.js";
import type { TypeScriptSession } from "../browser/typescript/language.js";
import type { Workspace } from "../workflows/workflows.js";
import { template } from "./nodeTemplate.js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { basicSetup } from "codemirror";
import { php } from "@codemirror/lang-php";
import { EditorView, keymap } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { indentWithTab } from "@codemirror/commands";
import {
  syntaxHighlighting,
  HighlightStyle,
  indentUnit,
} from "@codemirror/language";
import { setDiagnostics } from "@codemirror/lint";
import { tags } from "@lezer/highlight";
import { Code2, Download, Save, Plus, FileCode2 } from "lucide-react";
import { SourceError, type StudioClient } from "../host/StudioClient.js";
import { Modal } from "../shared/Modal.js";
import { message } from "../shared/message.js";
import "./source.css";

type Draft = { name: string; source: string; revision: string | null };
const style = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier], color: "#c4a1fc" },
  { tag: [tags.string, tags.regexp], color: "#7ce6c3" },
  { tag: [tags.number, tags.bool, tags.atom], color: "#ffb47d" },
  {
    tag: [tags.className, tags.typeName, tags.definition(tags.variableName)],
    color: "#ffcf93",
  },
  {
    tag: [tags.function(tags.variableName), tags.propertyName],
    color: "#6cdaff",
  },
  { tag: tags.comment, color: "#8ea3b7", fontStyle: "italic" },
]);

type Props = {
  client: StudioClient | NodeLibrary;
  space: Workspace;
  name: string | File;
  close: () => void;
  add: (type: string) => void;
};
export default function SourceEditor({
  client,
  name,
  close,
  add,
  space,
}: Props) {
  const [draft, load] = useState<Draft>();
  const [error, report] = useState("");
  const [proposed, rename] = useState("");
  const [starter, choose] = useState("value");
  useEffect(() => {
    if (!name) return;
    let active = true;
    (typeof name === "string"
      ? client.source(name)
      : client.language === "TypeScript"
        ? client.readSource(name)
        : Promise.reject(Error("Expected a PHP node name"))
    )
      .then((doc) => {
        if (active) load(doc);
      })
      .catch((e) => {
        if (active) report(message(e));
      });
    return () => {
      active = false;
    };
  }, [client, name]);
  if (draft)
    return (
      <Editor
        space={space}
        imported={name instanceof File}
        file={draft}
        client={client}
        close={close}
        add={add}
      />
    );
  const className = proposed
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");
  const valid =
    /^[A-Z][A-Za-z0-9]*$/.test(className) &&
    className.replace(/([a-z0-9])([A-Z])/g, "$1_$2").length <= 56;
  const initial = valid
    ? client.language === "TypeScript"
      ? client.template(className, starter)
      : template(className, starter)
    : undefined;
  return (
    <Modal
      title={
        name
          ? "Open " + client.language + " source"
          : "New " + client.language + " node"
      }
      close={close}
    >
      {name ? (
        error ? (
          <p role="alert">{error}</p>
        ) : (
          <p>
            Reading{" "}
            {typeof name === "string"
              ? name + "." + client.extension
              : name.name}
            …
          </p>
        )
      ) : (
        <form
          className="workflow-prompt new-source"
          onSubmit={(e) => {
            e.preventDefault();
            if (initial) load(initial);
          }}
        >
          <label>
            Node name
            <input
              required
              value={proposed}
              maxLength={56}
              onChange={(e) => rename(e.target.value)}
              placeholder="Word count"
            />
          </label>
          <p>
            {initial
              ? initial.name + "." + client.extension
              : "Use letters, digits and spaces. Start with a letter."}
          </p>
          <label>
            Starting point
            <select value={starter} onChange={(e) => choose(e.target.value)}>
              <option value="value">Text value · editable control</option>
              <option value="transform">Text transform · input socket</option>
              <option value="controls">
                Controls · slider, knob, dropdown and two outputs
              </option>
            </select>
          </label>
          <p>
            {client.language === "TypeScript"
              ? "Saved in this browser. Run executes trusted code with access to this site's storage."
              : "Saving creates a PHP file on the server. Its code runs with the application's permissions."}
          </p>
          <div>
            <button type="button" onClick={close}>
              Cancel
            </button>
            <button className="run" disabled={!valid}>
              <Code2 />
              Open editor
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function Editor({
  client,
  file,
  space,
  imported,
  close,
  add,
}: Omit<Props, "name"> & { file: Draft; imported: boolean }) {
  const compiler = useRef<TypeScriptSession>(null);
  const parent = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [saved, setSaved] = useState(file);
  const [source, update] = useState(file.source);
  const [busy, writing] = useState(false);
  const [error, report] = useState("");
  const [discard, confirm] = useState(false);
  const [created, setCreated] = useState("");
  const dirty = !saved.revision || saved.source !== source;
  useLayoutEffect(() => {
    if (!parent.current) return;
    const language =
      client.language === "TypeScript" ? client.openCompiler() : null;
    compiler.current = language;
    const cm = new EditorView({
      parent: parent.current,
      doc: file.source,
      extensions: [
        basicSetup,
        language ? language.extensions() : php(),
        syntaxHighlighting(style),
        indentUnit.of("    "),
        keymap.of([indentWithTab]),
        EditorState.lineSeparator.of(
          file.source.includes("\r\n") ? "\r\n" : "\n",
        ),
        EditorView.contentAttributes.of({
          "aria-label": client.language + " source",
          spellcheck: "false",
        }),
        EditorView.theme(
          {
            "&": { backgroundColor: "#101923", color: "#dbe6f3" },
            ".cm-content": { caretColor: "#60d3fb" },
            ".cm-activeLine, .cm-activeLineGutter": {
              backgroundColor: "#1a2a39",
            },
            ".cm-gutters": {
              border: "none",
              backgroundColor: "#101923",
              color: "#6c8397",
            },
            "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": {
              backgroundColor: "#294861",
            },
          },
          { dark: true },
        ),
        EditorView.updateListener.of((event) => {
          if (event.docChanged) {
            update(event.state.sliceDoc());
            report("");
            confirm(false);
          }
        }),
      ],
    });
    view.current = cm;
    const focus = requestAnimationFrame(() => cm.focus());
    return () => {
      cancelAnimationFrame(focus);
      cm.destroy();
      language?.dispose();
      compiler.current = null;
      view.current = null;
    };
  }, [file, client]);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function requestClose() {
    if (busy) return;
    if (dirty) confirm(true);
    else close();
  }
  async function save() {
    const cm = view.current;
    if (busy || !dirty || !cm) return;
    writing(true);
    report("");
    confirm(false);
    cm.dispatch(setDiagnostics(cm.state, []));
    try {
      let result;
      if (client.language === "TypeScript") {
        if (!compiler.current) throw Error("TypeScript editor is closed.");
        const { issues, compiled } = await compiler.current.build(
          cm.state.doc.toString(),
        );
        if (cm.state.sliceDoc() !== source)
          throw Error("Source changed while checking. Save again.");
        const first = issues[0];
        if (first) {
          cm.dispatch(
            setDiagnostics(
              cm.state,
              issues.map((i) => ({ ...i, severity: "error" as const })),
            ),
          );
          cm.dispatch({
            effects: EditorView.scrollIntoView(first.from, { y: "center" }),
          });
          throw Error(
            "Line " +
              cm.state.doc.lineAt(first.from).number +
              " · " +
              first.message,
          );
        }
        if (!compiled) throw Error("TypeScript produced no output.");
        result = await client.install(source, compiled, saved, space);
      } else
        result = await client.saveSource(file.name, source, saved.revision);
      setSaved(result);
      if (!file.revision) setCreated(result.type);
    } catch (e) {
      if (
        e instanceof SourceError &&
        e.line &&
        e.line <= cm.state.doc.lines &&
        cm.state.sliceDoc() === source
      ) {
        const line = cm.state.doc.line(e.line);
        cm.dispatch(
          setDiagnostics(cm.state, [
            {
              from: line.from,
              to: line.to,
              message: e.message,
              severity: "error",
            },
          ]),
        );
        cm.dispatch({
          effects: EditorView.scrollIntoView(line.from, { y: "center" }),
        });
        report("Line " + e.line + " · " + e.message);
      } else report(message(e));
    } finally {
      writing(false);
    }
  }
  return (
    <Modal title={saved.name + "." + client.extension} close={requestClose}>
      <section
        className="node-source"
        onKeyDownCapture={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            e.stopPropagation();
            if (!imported || saved.revision) void save();
            else
              report("Review the source and choose Install node to confirm.");
          }
        }}
      >
        <div className="source-status">
          <FileCode2 size={16} />
          {client.language}
          {client.language === "TypeScript" && (
            <button
              onClick={() =>
                download(source, saved.name + ".ts", "text/plain;charset=utf-8")
              }
            >
              <Download size={15} /> Export .ts
            </button>
          )}
          <span>
            {busy
              ? "Saving…"
              : dirty
                ? saved.revision
                  ? "Unsaved changes"
                  : imported
                    ? "Review before installing"
                    : "New file"
                : client.language === "TypeScript"
                  ? "Saved in browser"
                  : "Saved on server"}
          </span>
        </div>
        <div className="code-surface" ref={parent} />
        {error && (
          <div className="source-error" role="alert">
            {error}
          </div>
        )}
        <div className="source-actions">
          {discard ? (
            <>
              <span>Discard unsaved changes?</span>
              <button
                onClick={() => {
                  confirm(false);
                  view.current?.focus();
                }}
              >
                Keep editing
              </button>
              <button className="discard" onClick={close}>
                Discard
              </button>
            </>
          ) : (
            <>
              <span>
                {client.language === "TypeScript"
                  ? imported && !saved.revision
                    ? "Only install code you trust. A running node can read or change this site’s browser storage."
                    : "Ctrl + Space for suggestions · Run executes the saved version."
                  : saved.revision
                    ? "Changing ports or controls can invalidate workflows."
                    : "Read inputs and controls from $context. Return one value per output."}
              </span>
              <button onClick={requestClose} disabled={busy}>
                {dirty ? "Cancel" : "Done"}
              </button>
              <button
                className="run"
                disabled={busy || !dirty}
                onClick={save}
                title={
                  imported && !saved.revision
                    ? "Review the source before installing"
                    : "Ctrl / ⌘ S"
                }
              >
                <Save />
                {imported && !saved.revision ? "Install node" : "Save source"}
              </button>
              {created && !dirty && (
                <button className="run" onClick={() => add(created)}>
                  <Plus />
                  Add to workflow
                </button>
              )}
            </>
          )}
        </div>
      </section>
    </Modal>
  );
}
