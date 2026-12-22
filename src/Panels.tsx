import { VersionInspector } from "./CompositionUI.js";
import { useRef } from "react";
import { Box, Boxes, Download } from "lucide-react";
import { same } from "@werft/graph-web/compositions";
import {
  server,
  type ScalarResult,
  catalog,
  describe,
  values,
} from "./host.js";
import { definition, find, type Poster as Artwork } from "@werft/poster-engine";
import { Controls } from "./Controls.js";
import { expose } from "./document.js";
import { Poster } from "./Poster.js";
import type { Session } from "./useProject.js";
export function Inspector({
  s,
  publish,
}: {
  s: Session;
  publish: (type: string) => void;
}) {
  const id = s.ids.length === 1 ? s.ids[0] : undefined;
  if (!id) return <p>Select one node to edit its properties.</p>;
  const node = find(s.graph, id);
  const linked = s.doc.definitions.find(
    (x) => x.id === node.type && x.publication,
  );
  const info = describe(s.doc).spec(node.type);
  const d = s.key ? definition(s.doc, s.key) : undefined;
  return (
    <>
      <h3>{info.title}</h3>
      <Controls
        spec={info}
        graph={s.graph}
        id={id}
        v={values(s.doc, node)}
        set={(key, value) => s.setValue(id, key, value)}
      />
      {!Object.hasOwn(catalog, node.type) && (
        <>
          {linked ? (
            <VersionInspector
              key={node.id + ":" + node.type}
              node={node}
              d={linked}
              s={s}
            />
          ) : (
            <>
              <button onClick={() => s.open(node.type, node.id)}>
                <Boxes size={16} /> Edit composition
              </button>
              <button onClick={() => publish(node.type)}>
                Save to composition library
              </button>
            </>
          )}
          <button
            onClick={() =>
              s.edit((g) => {
                find(g, id).values = {};
              })
            }
          >
            Reset overrides
          </button>
        </>
      )}
      {d && (
        <>
          <h4>Expose on {d.name}</h4>
          {(["inputs", "outputs", "parameters"] as const).map((side) => {
            const list =
              side === "parameters"
                ? info.controls.map((c) => ({ id: c.key, label: c.label }))
                : info[side];
            return list.map((p) => {
              const e = { node: id, port: p.id };
              const exposed = d[side].some((b) => same(b.target, e));
              return (
                <label className="public" key={side + p.id}>
                  <input
                    type="checkbox"
                    checked={exposed}
                    onChange={() =>
                      s.edit((_, doc) => expose(doc, s.key, side, e))
                    }
                  />
                  {p.label}
                  <small>{side}</small>
                </label>
              );
            });
          })}
        </>
      )}
    </>
  );
}
export function download(content: string, file: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.download = file;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export type Result = ScalarResult | { id: string; poster: Artwork };
export function Output({
  item,
  index,
  show,
}: {
  item: Result;
  index: number;
  show?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  if ("value" in item)
    return (
      <article className="release">
        <strong>
          {item.title} · {index}
        </strong>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {String(item.value)}
        </pre>
        <button
          onClick={() =>
            download(
              String(item.value),
              "result-" + index + ".txt",
              "text/plain",
            )
          }
        >
          Download text
        </button>
      </article>
    );
  return (
    <div className="artifact" ref={ref}>
      <button
        className="picture"
        disabled={!show}
        onClick={show}
        aria-label="View poster"
      >
        <Poster art={item.poster} />
      </button>
      <button
        onClick={() => {
          const svg = ref.current?.querySelector("svg.poster");
          if (svg)
            download(
              new XMLSerializer().serializeToString(svg),
              "poster-" + index + ".svg",
              "image/svg+xml",
            );
        }}
      >
        <Download size={16} /> Download SVG · {index}
      </button>
    </div>
  );
}
export function Help() {
  return (
    <>
      <h3>
        <Box size={18} /> Canvas shortcuts
      </h3>
      <p>
        Drag the grid to pan. Scroll to zoom. Drag a header to move a node.
        Shift-click or Shift-drag to select several.
      </p>
      <p>
        Drag between sockets or click two ends. Right-click an input to unplug.
        Release a cable on the grid to add a compatible node. Press Escape to
        cancel.
      </p>
      <p>
        Press Space or Ctrl / ⌘ K to search. Use ↑ and ↓ to choose and Enter to
        add. Double-click the grid to search at that spot. Right-click a
        selection to compose it. Double-click a local composition header to edit
        its definition.
      </p>
      <p>
        Right-click a local composition and choose Save to composition library.
        Insert a linked version from the library in any workflow. Click its
        version to update, roll back or make an independent local copy.
      </p>
      <p>
        Use the inspector inside a composition to expose controls. Change their
        values on an instance to override defaults.
      </p>
      <p>
        Delete removes the selection. Use Ctrl / ⌘ with Z to undo, Shift Z to
        redo, D to duplicate, G to compose, S to save, or Shift S to save a
        copy.
      </p>
      {server ? (
        <>
          <p>
            Use Workflow interface to name controls, open inputs and outputs.
            Queue uses a snapshot of this tab. External calls use the last save.
          </p>
          <p>
            Click a node’s pause icon to stop after execution. Right-click for a
            breakpoint before execution. Use Run queue to inspect values, step
            or continue. Cancellation takes effect between nodes and keeps
            earlier writes.
          </p>
          <p>
            Connect Preview text for an inline result, Output text for the
            output list, or Save text to write a file. An unused socket alone
            publishes nothing.
          </p>
        </>
      ) : (
        <p>
          Run sends the document to the poster runner. Output snapshots are kept
          for this session.
        </p>
      )}
    </>
  );
}
