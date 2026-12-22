import { SavedFile } from "./Results.js";
import { DebugButton } from "./RunPanel.js";
import type { Queue } from "./useQueue.js";
import { availableUpdate } from "./compositionLibrary.js";
import { connect } from "./document.js";
import type { CableDrop } from "@werft/graph-web";
import { Controls, Dial, type SetField } from "./Controls.js";
import { useMemo, useState } from "react";
import {
  Editor,
  type Card,
  type Viewport,
  type EditorAPI,
  type Point,
} from "@werft/graph-web";
import { same } from "@werft/graph-web/compositions";
import { server, catalog, describe, values } from "./host.js";
import {
  execute,
  type Control,
  type Values,
  type Socket,
  type Block,
} from "@werft/poster-engine";
import { Boxes, ChevronRight, Link2 } from "lucide-react";
import { colors, Lines, Poster } from "./Poster.js";
import type { Session } from "./useProject.js";
const inks: Record<string, string> = {
  string: "#c6a2ff",
  bool: "#ffad68",
  int: "#51dfcd",
  text: "#c6a2ff",
  palette: "#ffad68",
  waves: "#51dfcd",
};
function port(p: Socket) {
  return { ...p, color: inks[p.signal] ?? "#8adeff" };
}
function Waves({
  v,
  set,
  list,
}: {
  v: Values;
  set: SetField;
  list: Control[];
}) {
  const [knobs, toggle] = useState(true);
  return (
    <>
      <svg viewBox="0 0 360 94" className="scope">
        <Lines v={v} stroke="#58e2d2" small />
      </svg>
      <div className="switcher">
        {["Knobs", "Faders"].map((label, i) => (
          <button
            key={i}
            aria-pressed={knobs === (i === 0)}
            onClick={() => toggle(!i)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="meters">
        {list.map((c) => {
          if (c.kind !== "integer") return null;
          const value = Number(v[c.key]);
          const dial = knobs && c.key !== "spacing";
          if (dial)
            return (
              <Dial
                key={c.key}
                label={c.label}
                min={c.min}
                max={c.max}
                step={1}
                value={value}
                change={(x) => set(c.key, x)}
              />
            );
          return (
            <label className="fader" key={c.key}>
              <span>{c.label}</span>
              <input
                aria-label={c.label}
                title={String(value)}
                type="range"
                min={c.min}
                max={c.max}
                value={value}
                onChange={(e) => set(c.key, e.target.valueAsNumber)}
              />
            </label>
          );
        })}
      </div>
    </>
  );
}
export const cardWidth = (type: string) =>
  type === "print" ? 364 : type === "text" ? 320 : 300;
export type CanvasProps = {
  session: Session;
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
  const { spec, compatible } = describe(doc);
  const outputs = useMemo(
    () => (server ? [] : execute({ ...doc, root: graph })),
    [doc, graph],
  );
  function open(n: Block) {
    if (Object.hasOwn(catalog, n.type) || s.locked.has(n.type)) inspect(n.id);
    else s.open(n.type, n.id);
  }
  const cards: Card[] = graph.nodes.map((n) => {
    const def = spec(n.type);
    const v = values(doc, n);
    const set: SetField = (field, value) => s.setValue(n.id, field, value);
    const builtin = Object.hasOwn(catalog, n.type);
    const link = doc.definitions.find((d) => d.id === n.type)?.publication;
    const newer = availableUpdate(s.library, n.type, link);
    const stored = queue.here?.files.find(
      (file) => file.node === s.address(n.id),
    );
    const art = outputs.find((o) => o.id === n.id);
    return {
      id: n.id,
      position: n.position,
      title: def.title,
      headerAction:
        server && s.placed ? (
          <DebugButton q={queue} title={def.title} id={s.address(n.id)} />
        ) : null,
      inputs: def.inputs.map(port),
      outputs: def.outputs.map(port),
      width: cardWidth(n.type),
      tint:
        (
          {
            text: "#383951",
            palette: "#413b3a",
            waves: "#254145",
            print: "#263f4f",
          } as Record<string, string>
        )[n.type] ?? "#34496a",
      body:
        n.type === "print" ? (
          <Poster art={art?.poster ?? {}} />
        ) : n.type === "waves" ? (
          <Waves v={v} set={set} list={def.controls} />
        ) : (
          <>
            {link ? (
              <button className="inside linked" onClick={() => open(n)}>
                <Link2 size={16} />
                Linked · v{link.version}
                {newer && <small>v{newer.version} available</small>}
                <ChevronRight size={16} />
              </button>
            ) : (
              !builtin && (
                <button className="inside" onClick={() => open(n)}>
                  <Boxes size={16} />
                  Edit composition
                  <ChevronRight size={16} />
                </button>
              )
            )}
            {n.type === "preview_text_v1" && (
              <pre className="node-preview">
                {String(
                  queue.here?.outputs.find(
                    (o) => o.preview && o.id === s.address(n.id) + "/result",
                  )?.value ?? "Run to preview",
                )}
              </pre>
            )}
            <Controls spec={def} graph={graph} id={n.id} v={v} set={set} />
            {(n.type === "save_text_v1" || n.type === "save_png_v1") && (
              <small className="save-hint">
                {v.workflow !== "off"
                  ? "Recovery includes workflow controls and run inputs. "
                  : ""}
                {"Use subfolders and tokens, e.g. myfolder/mytext-<DD-MM-YYYY>." +
                  (n.type === "save_png_v1" ? "png" : "txt")}
              </small>
            )}
            {stored && <SavedFile file={stored} />}
            {n.type === "palette" && (
              <div className="chips">
                {colors(v).map((color) => (
                  <div
                    key={color}
                    title={color}
                    style={{ background: color }}
                  />
                ))}
              </div>
            )}
          </>
        ),
    };
  });
  return (
    <Editor
      cards={cards}
      cables={graph.cables}
      selection={s.ids}
      onSelect={s.select}
      api={api}
      initialView={view}
      onView={onView}
      onOpen={(id) => {
        const n = graph.nodes.find((n) => n.id === id);
        if (n) open(n);
      }}
      onMove={(positions) =>
        s.edit((g) => {
          for (const n of g.nodes)
            n.position = positions.get(n.id) ?? n.position;
        })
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
