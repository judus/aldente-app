import { loopIds } from "../graph/loops.js";
import { cableInspection } from "../execution/trace.js";
import { RoutingControls } from "../nodes/Routing.js";
import { SavedFile, saveExtensions } from "../results/Results.js";
import { RunDetails } from "../execution/RunDetails.js";
import { DebugButton } from "../execution/RunPanel.js";
import type { Queue } from "../execution/useQueue.js";
import { availableUpdate } from "../compositions/compositionLibrary.js";
import { duplicate } from "../graph/selection.js";
import { moveItems, items, connect } from "../graph/document.js";
import type { CableDrop } from "@maduser/aldente-app/editor";
import { Controls, type SetField } from "../nodes/Controls.js";
import { LocalPreviews } from "../execution/useBrowserRuns.js";
import { useMemo, useContext } from "react";
import {
  Editor,
  type LayoutOptions,
  type Card,
  type Viewport,
  type EditorAPI,
  type Point,
} from "@maduser/aldente-app/editor";
import { same } from "@maduser/aldente-app/compositions";
import { demo, server, catalog, describe } from "../host/host.js";
import { type Socket, type Block } from "@maduser/aldente-app/graph";
import { Boxes, ChevronRight, Link2 } from "lucide-react";
import type { Session } from "../graph/useProject.js";
import { PdfPreview } from "../results/PdfPreview.js";
const inks: Record<string, string> = {
  "Maduser\\Aldente\\Graph\\NodeError": "#ff827f",
  string: "#c6a2ff",
  bool: "#ffad68",
  int: "#51dfcd",
  ...demo?.inks,
};
function port(p: Socket) {
  return { ...p, color: inks[p.signal] ?? "#8adeff" };
}
export const cardWidth = (type: string) =>
  demo?.widths[type] ?? (type === "preview_pdf_v1" ? 420 : 300);
export type CanvasProps = {
  session: Session;
  layout: LayoutOptions;
  queue: Queue;
  api: (api: EditorAPI) => void;
  view: Viewport | undefined;
  onView: (view: Viewport) => void;
  menu: (point: Point, id?: string) => void;
  add: (point: Point, screen: Point) => void;
  drop: (event: CableDrop) => void;
  inspect: (id: string) => void;
};
export function Canvas({
  session: s,
  layout,
  queue,
  api,
  view,
  onView,
  menu,
  add,
  drop,
  inspect,
}: CanvasProps) {
  const { graph, doc } = s;
  const local = useContext(LocalPreviews);
  const { values, instance, compatible, port: socket } = describe(doc);
  const body = useMemo(
    () => (s.blocked ? undefined : demo?.cards({ ...doc, root: graph })),
    [doc, graph, s.blocked],
  );
  function open(n: Block) {
    if (!doc.definitions.some((d) => d.id === n.type) || s.locked.has(n.type))
      inspect(n.id);
    else s.open(n.type, n.id);
  }
  const loops = loopIds(graph);
  const cards: Card[] = graph.nodes.map((n) => {
    const def = instance(graph, n);
    const value = local.get(s.address(n.id));
    const v = values(n);
    const set: SetField = (field, value) => s.setValue(n.id, field, value);
    const missing = s.missing.has(n.type);
    const builtin = Object.hasOwn(catalog, n.type);
    const link = doc.definitions.find((d) => d.id === n.type)?.publication;
    const newer = availableUpdate(s.library, n.type, link);
    const preview = queue.here?.pdfPreviews.findLast(
      (p) => p.node === s.address(n.id),
    );
    const stored = queue.here?.files.find(
      (file) => file.node === s.address(n.id),
    );
    return {
      id: n.id,
      position: n.position,
      title: n.title ?? def.title,
      warning: missing
        ? "Missing node implementation"
        : s.affected.has(n.type)
          ? "Contains missing nodes"
          : undefined,
      headerAction:
        server && s.placed && !missing ? (
          <DebugButton
            q={queue}
            title={n.title ?? def.title}
            id={s.address(n.id)}
          />
        ) : null,
      bottomPorts: def.bottomPorts,
      inputs: def.inputs.map((p) => {
        if (p.signal !== "$R") return port(p);
        const cable = graph.cables.find(
          (c) => c.to.node === n.id && c.to.port === p.id,
        );
        const signal = cable
          ? socket(graph, cable.from, "outputs").signal
          : p.signal;
        return port({ ...p, signal });
      }),
      outputs: def.outputs.map(port),
      width: cardWidth(n.type),
      size: n.size,
      collapsed: n.collapsed,
      minimum: { width: 220 },
      tint:
        n.tint ??
        demo?.tints[n.type] ??
        (def.category === "Loops" ? "#255455" : "#34496a"),
      body: missing ? (
        n.title ? (
          <code className="missing-type">{n.type}</code>
        ) : null
      ) : (
        (body?.(n, def, v, set) ?? (
          <>
            {link ? (
              <button className="inside linked nodrag" onClick={() => open(n)}>
                <Link2 size={16} />
                Linked · v{link.version}
                {newer && <small>v{newer.version} available</small>}
                <ChevronRight size={16} />
              </button>
            ) : (
              !builtin && (
                <button className="inside nodrag" onClick={() => open(n)}>
                  <Boxes size={16} />
                  Edit composition
                  <ChevronRight size={16} />
                </button>
              )
            )}
            {n.type === "preview_pdf_v1" && !n.collapsed && (
              <PdfPreview
                key={preview?.id}
                bytes={value instanceof Uint8Array ? value : undefined}
                url={
                  server && queue.here && preview
                    ? server.base +
                      "/runs/" +
                      queue.here.id +
                      "/previews/" +
                      preview.id
                    : undefined
                }
              />
            )}
            {n.type === "preview_text_v1" && (
              <pre className="node-preview nodrag">
                {String(
                  typeof value === "string"
                    ? value
                    : queue.here?.capture
                      ? (queue.observations.get(s.address(n.id))?.outputs
                          .result ?? "Unavailable")
                      : (queue.here?.outputs.findLast(
                          (o) =>
                            o.preview && o.id === s.address(n.id) + "/result",
                        )?.value ?? "Run to preview"),
                )}
              </pre>
            )}
            <RunDetails
              title={n.title ?? def.title}
              entry={queue.observations.get(s.address(n.id))}
            />
            {demo?.beforeControls(n, graph, v, set)}
            <Controls
              inlineInputs
              spec={def}
              graph={graph}
              id={n.id}
              v={v}
              set={set}
            />
            <RoutingControls s={s} node={n} spec={def} />
            {Object.hasOwn(saveExtensions, n.type) && (
              <small className="save-hint">
                {v.workflow !== "off"
                  ? "Recovery includes workflow controls and run inputs. "
                  : ""}
                {"Use subfolders and tokens, e.g. myfolder/file-<DD-MM-YYYY>." +
                  saveExtensions[n.type]}
              </small>
            )}
            {stored && <SavedFile file={stored} />}
            {demo?.swatches(n.type, v)}
          </>
        ))
      ),
    };
  });
  for (const a of graph.annotations ?? []) {
    cards.push({
      fixedOpen: true,
      id: a.id,
      position: a.position,
      size: a.size,
      width: a.kind === "note" ? 240 : 400,
      inputs: [],
      outputs: [],
      title: a.kind === "note" ? "Note" : a.text,
      tint: a.tint,
      ...(a.kind === "frame" ? { backdrop: true, members: a.members } : {}),
      body:
        a.kind === "note" ? <div className="sticky-text">{a.text}</div> : null,
    });
  }
  return (
    <Editor
      cards={cards}
      layout={layout}
      onCollapse={(id, collapsed) =>
        s.edit((g) => {
          const node = g.nodes.find((n) => n.id === id);
          if (!node) throw Error("Missing node");
          if (collapsed) node.collapsed = true;
          else delete node.collapsed;
        })
      }
      onResize={(id, position, size) =>
        s.edit((g) => {
          const node = items(g).find((n) => n.id === id);
          if (!node) throw Error("Missing node");
          node.position = position;
          if (size) node.size = size;
          else delete node.size;
        })
      }
      onWaypoints={(cable, points) =>
        s.edit((g) => {
          const target = g.cables.find((c) => same(c.to, cable.to));
          if (!target) throw Error("Missing cable");
          if (points.length) target.waypoints = points;
          else delete target.waypoints;
        })
      }
      cables={graph.cables}
      selection={s.ids}
      onSelect={s.select}
      api={api}
      initialView={view}
      onView={onView}
      onOpen={(id) => {
        const n = graph.nodes.find((n) => n.id === id);
        if (n) open(n);
        else inspect(id);
      }}
      onMove={(positions) => s.edit((g) => moveItems(g, positions))}
      onDuplicate={(ids, offset) => s.edit((g) => duplicate(g, ids, offset))}
      inspection={(c) =>
        queue.observations.size
          ? cableInspection(
              queue.observations,
              s.address,
              loops,
              c,
              socket(graph, c.from, "outputs").signal,
            )
          : undefined
      }
      hint={(c) => compatible(graph, c)}
      onConnect={(c) =>
        s.edit((g) => {
          connect(g, c);
        })
      }
      onDisconnect={(end) =>
        s.edit((g) => {
          g.cables = g.cables.filter((c) => !same(c.to, end));
        })
      }
      onMenu={menu}
      onAdd={add}
      onCableDrop={drop}
    />
  );
}
