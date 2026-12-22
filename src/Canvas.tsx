import { useMemo, useState } from "react";
import {
  Editor,
  Field,
  type Card,
  type Viewport,
  type EditorAPI,
  type Point,
} from "@werft/graph-web";
import { same } from "@werft/graph-web/compositions";
import {
  catalog,
  describe,
  execute,
  compatible,
  values,
  type Control,
  type Values,
  type Socket,
  type Block,
} from "@werft/poster-engine";
import { Boxes, ChevronRight } from "lucide-react";
import { colors, Lines, Poster } from "./Poster.js";
import type { Session } from "./useProject.js";
const inks = { text: "#c6a2ff", palette: "#ffad68", waves: "#51dfcd" };
function port(p: Socket) {
  return { ...p, color: inks[p.signal] };
}
type SetField = (key: string, value: number | string | boolean) => void;
export function Controls({
  list,
  v,
  set,
}: {
  list: Control[];
  v: Values;
  set: SetField;
}) {
  return list.map((c) => {
    const attr = { key: c.key };
    const field = {
      label: c.label,
      onChange: (x: number | string | boolean) => set(c.key, x),
    };
    switch (c.kind) {
      case "toggle":
        return (
          <Field
            key={attr.key}
            {...field}
            kind="toggle"
            value={Boolean(v[c.key])}
          />
        );
      case "integer":
        return (
          <Field
            key={attr.key}
            {...field}
            kind="integer"
            value={Number(v[c.key])}
            min={c.min}
            max={c.max}
          />
        );
      case "line":
      case "text":
        return (
          <Field
            key={attr.key}
            {...field}
            kind={c.kind}
            value={String(v[c.key])}
            maxLength={120}
          />
        );
      case "menu":
      case "cycle":
        return (
          <Field
            key={attr.key}
            {...field}
            kind={c.kind}
            value={String(v[c.key])}
            options={c.options}
          />
        );
    }
  });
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
          const angle = (270 * (value - c.min)) / (c.max - c.min) - 135;
          return (
            <label className={dial ? "dial" : "fader"} key={c.key}>
              {dial && (
                <span className="ticks">
                  <span
                    className="knob"
                    style={{ transform: "rotate(" + angle + "deg)" }}
                  />
                </span>
              )}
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
export type CanvasProps = {
  session: Session;
  api: (api: EditorAPI) => void;
  view: Viewport | undefined;
  onView: (view: Viewport) => void;
  menu: (point: Point, id?: string) => void;
  add: (point: Point) => void;
  inspect: (id: string) => void;
};
export function Canvas({
  session: s,
  api,
  view,
  onView,
  menu,
  add,
  inspect,
}: CanvasProps) {
  const { graph, doc } = s;
  const { spec } = describe(doc);
  const outputs = useMemo(() => execute({ ...doc, root: graph }), [doc, graph]);
  function open(n: Block) {
    if (Object.hasOwn(catalog, n.type)) inspect(n.id);
    else s.open(n.type);
  }
  const cards: Card[] = graph.nodes.map((n) => {
    const def = spec(n.type);
    const v = values(doc, n);
    const set: SetField = (field, value) => s.setValue(n.id, field, value);
    const builtin = Object.hasOwn(catalog, n.type);
    const art = outputs.find((o) => o.id === n.id);
    return {
      id: n.id,
      position: n.position,
      title: def.title,
      inputs: def.inputs.map(port),
      outputs: def.outputs.map(port),
      width: n.type === "print" ? 364 : n.type === "text" ? 320 : 300,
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
            {!builtin && (
              <button className="inside" onClick={() => open(n)}>
                <Boxes size={16} />
                Edit composition
                <ChevronRight size={16} />
              </button>
            )}
            <Controls list={def.controls} v={v} set={set} />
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
      hint={(c) => compatible(doc, graph, c)}
      onConnect={(c) =>
        s.edit((g) => {
          g.cables = g.cables.filter((old) => !same(old.to, c.to));
          g.cables.push(c);
        })
      }
      onDisconnect={(end) =>
        s.edit((g) => {
          g.cables = g.cables.filter((c) => !same(c.to, end));
        })
      }
      onMenu={menu}
      onAdd={add}
    />
  );
}
