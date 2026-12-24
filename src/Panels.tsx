import {
  type Bindings,
  actions,
  commands,
  keys,
  formatKey,
} from "./shortcuts.js";
import { AnnotationInspector } from "./Annotations.js";
import { RoutingControls } from "./Routing.js";
import { VersionInspector } from "./CompositionUI.js";
import type { Print } from "./poster/Gallery.js";
import { download } from "./download.js";
import { Box, Boxes } from "lucide-react";
import { same } from "@werft/graph-web/compositions";
import { demo, server, type ScalarResult, catalog, describe } from "./host.js";
import { definition, find } from "@werft/graph-model";
import { Controls } from "./Controls.js";
import { expose } from "./document.js";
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
  const annotation = s.graph.annotations?.find((a) => a.id === id);
  if (annotation)
    return <AnnotationInspector s={s} item={annotation} key={id} />;
  const node = find(s.graph, id);
  const linked = s.doc.definitions.find(
    (x) => x.id === node.type && x.publication,
  );
  const { values, instance } = describe(s.doc);
  const info = instance(s.graph, node);
  const d = s.key ? definition(s.doc, s.key) : undefined;
  return (
    <>
      <h3>{node.title ?? info.title}</h3>
      {node.title && <small>{info.title}</small>}
      <Controls
        spec={info}
        graph={s.graph}
        id={id}
        v={values(node)}
        set={(key, value) => s.setValue(id, key, value)}
      />
      <RoutingControls s={s} node={node} spec={info} />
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
                : info[side].filter((p) => p.signal !== "$R");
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
export type Result = ScalarResult | Print;
export function Output({
  item,
  index,
  show,
}: {
  item: Result;
  index: number;
  show?: () => void;
}) {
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
  if (!demo) throw Error("Unexpected output type");
  return <demo.Gallery item={item} index={index} show={show} />;
}
export function Help({ shortcuts }: { shortcuts: Bindings }) {
  return (
    <>
      <h3>
        <Box size={18} /> Canvas shortcuts
      </h3>
      <p>
        Drag the grid to pan. Shift-drag to add nodes inside a rectangle or
        Shift-click individual nodes to toggle them. Select all includes nodes,
        frames and notes in the current graph. Click empty space to clear the
        selection. Drag a node outside controls and sockets to move it. Alt-drag
        a node or selection to duplicate it. Escape cancels the copy. Copies
        keep incoming cables and connections within the selection. Choose
        Arrange selection to align nodes or distribute three or more with equal
        gaps.
      </p>
      <p>
        Drag a selected node’s edges or lower-right grip to resize. Double-click
        the grip to reset. Use Grid and guides, the magnet and Cable style
        beside zoom. Choose grid or guide snapping. The magnet turns snapping on
        or off across workflows.
      </p>
      <p>
        Choose Node appearance to rename an instance or tint a selection. Frame
        selection keeps members together. Double-click a frame header to edit
        membership. Removing the frame keeps its nodes.
      </p>
      <p>
        Add note and Camera bookmarks sit beside zoom. Bookmarks last for the
        open tab. Auto arrange previews a layout before you apply it. Frames,
        their members and notes stay put.
      </p>
      {server && (
        <p>
          Enable Trace execution before Queue. Pick a loop iteration in the
          queue and hover cables to inspect values. Previews may contain
          sensitive data and expire after 15 minutes.
        </p>
      )}
      <p>
        Double-click a cable to add a waypoint. Drag it to reroute the cable.
        Double-click the point to remove it.
      </p>
      <p>
        Toggle the right inspector from the top bar or double-click a node
        header. The left panel stays open.
      </p>
      <p>
        Drag between sockets or click two ends. Right-click an input to unplug.
        Release a cable on the grid to add a compatible node. Press Escape to
        cancel.
      </p>
      <p>
        In node search use ↑ and ↓ to choose and Enter to add. Double-click the
        grid to search at that spot. Right-click a selection to compose it.
        Double-click a local composition header to edit its definition.
      </p>
      {catalog.for_each_v1 && (
        <p>
          Feed For Each a collection or JSON array. Place the body below the
          loop. Wire Send to your processing nodes and connect their output back
          to Return. Results collects one value per active return. Leave Return
          open for side effects only. Flatten removes one level from nested
          collections. Continue skips the current item and Break stops the loop.
          Right-click For Each to collapse the loop into a reusable composition.
        </p>
      )}
      <p>
        Right-click a local composition and choose Save to composition library.
        Insert a linked version from the library in any workflow. Click its
        version to update, roll back or make an independent local copy.
      </p>
      <p>
        Use the inspector inside a composition to expose controls. Change their
        values on an instance to override defaults.
      </p>
      <h3>Cut or copy between workflows</h3>
      <p>
        Cut or copy a selection, switch workflow tabs and paste at the pointer.
        Cutting a frame includes its members. Undo the cut in the source tab to
        restore the original connections. Internal cables and nested
        compositions travel together. Incoming cables reconnect only in the
        original graph. The Studio clipboard clears on reload.
      </p>
      <h3>Keyboard shortcuts</h3>
      <p>Change keys in Settings → Shortcuts.</p>
      <dl className="shortcut-guide">
        {actions.map((id) => {
          const bound = keys(shortcuts, id);
          return bound.length ? (
            <div key={id}>
              <dt>{commands[id].title}</dt>
              <dd>{bound.map(formatKey).join(" or ")}</dd>
            </div>
          ) : null;
        })}
      </dl>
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
