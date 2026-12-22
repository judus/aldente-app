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
import { Code2, Save, Plus, FileCode2 } from "lucide-react";
import { SourceError, type StudioClient } from "./host.js";
import { Modal } from "./Modal.js";
import { message } from "./workflows.js";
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

function template(name: string, transform: boolean): Draft {
  const title = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  const id = title.replaceAll(" ", "_").toLowerCase() + "_v1";
  return {
    name,
    revision: null,
    source: `<?php

declare(strict_types=1);

namespace Werft\\Nodes;

use Werft\\Graph\\Node;

#[Node('${id}', '${title}', 'Custom')]
final class ${name}
{
    public function __invoke(string $text${transform ? "" : " = 'Hello Werft'"}): string
    {
        return ${transform ? "mb_strtoupper($text)" : "$text"};
    }
}
`,
  };
}

type Props = {
  client: StudioClient;
  name: string;
  close: () => void;
  add: (type: string) => void;
};
export default function SourceEditor({ client, name, close, add }: Props) {
  const [draft, load] = useState<Draft>();
  const [error, report] = useState("");
  const [proposed, rename] = useState("");
  const [transform, toggle] = useState(false);
  useEffect(() => {
    if (!name) return;
    let active = true;
    client
      .source(name)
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
    return <Editor file={draft} client={client} close={close} add={add} />;
  const className = proposed
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");
  const valid =
    /^[A-Z][A-Za-z0-9]*$/.test(className) &&
    className.replace(/([a-z0-9])([A-Z])/g, "$1_$2").length <= 56;
  return (
    <Modal title={name ? "Open PHP source" : "New PHP node"} close={close}>
      {name ? (
        error ? (
          <p role="alert">{error}</p>
        ) : (
          <p>Reading {name}.php…</p>
        )
      ) : (
        <form
          className="workflow-prompt new-source"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) load(template(className, transform));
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
            {valid
              ? className + ".php"
              : "Use letters, digits and spaces. Start with a letter."}
          </p>
          <label>
            Starting point
            <select
              value={transform ? "transform" : "value"}
              onChange={(e) => toggle(e.target.value === "transform")}
            >
              <option value="value">Text value · editable control</option>
              <option value="transform">Text transform · input socket</option>
            </select>
          </label>
          <p>
            Saving creates a PHP file on the server. Its code runs with the
            application's permissions.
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
  close,
  add,
}: Omit<Props, "name"> & { file: Draft }) {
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
    const cm = new EditorView({
      parent: parent.current,
      doc: file.source,
      extensions: [
        basicSetup,
        php(),
        syntaxHighlighting(style),
        indentUnit.of("    "),
        keymap.of([indentWithTab]),
        EditorState.lineSeparator.of(
          file.source.includes("\r\n") ? "\r\n" : "\n",
        ),
        EditorView.contentAttributes.of({
          "aria-label": "PHP source",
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
      view.current = null;
    };
  }, [file]);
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
      const result = await client.saveSource(file.name, source, saved.revision);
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
    <Modal title={file.name + ".php"} close={requestClose}>
      <section
        className="php-source"
        onKeyDownCapture={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            e.stopPropagation();
            void save();
          }
        }}
      >
        <div className="source-status">
          <FileCode2 size={16} />
          PHP
          <span>
            {busy
              ? "Saving…"
              : dirty
                ? saved.revision
                  ? "Unsaved changes"
                  : "New file"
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
                {saved.revision
                  ? "Keep existing sockets and control types for this version."
                  : "Required arguments become sockets. Defaults create controls."}
              </span>
              <button onClick={requestClose} disabled={busy}>
                {dirty ? "Cancel" : "Done"}
              </button>
              <button
                className="run"
                disabled={busy || !dirty}
                onClick={save}
                title="Ctrl / ⌘ S"
              >
                <Save />
                Save source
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
