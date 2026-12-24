import { useState } from "react";
import { Dial, type SetField } from "../nodes/Controls.js";
import type { Control, Values, Block, Spec } from "@maduser/aldente/graph";
import type { Print } from "./Gallery.js";
import { colors, Lines, Poster } from "./Poster.js";

export const widths: Record<string, number> = { print: 364, text: 320 };
export const inks: Record<string, string> = {
  text: "#c6a2ff",
  palette: "#ffad68",
  waves: "#51dfcd",
};
export const tints: Record<string, string> = {
  text: "#383951",
  palette: "#413b3a",
  waves: "#254145",
  print: "#263f4f",
};

export function body(
  node: Block,
  def: Spec,
  v: Values,
  set: SetField,
  outputs: Print[],
) {
  if (node.type === "print")
    return <Poster art={outputs.find((o) => o.id === node.id)?.poster ?? {}} />;
  if (node.type === "waves")
    return <Waves v={v} set={set} list={def.controls} />;
  return null;
}

export function swatches(type: string, v: Values) {
  if (type !== "palette") return null;
  return (
    <div className="chips">
      {colors(v).map((color) => (
        <div key={color} title={color} style={{ background: color }} />
      ))}
    </div>
  );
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
      <div className="switcher nodrag">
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
      <div className="meters nodrag">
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
            <label className="fader nodrag" key={c.key}>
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
export function ImportYaml({
  set,
  connected,
}: {
  set: SetField;
  connected: boolean;
}) {
  const [issue, report] = useState("");
  return (
    <div className="demo-yaml nodrag">
      <label>
        Import YAML
        <input
          type="file"
          aria-label="Import YAML"
          accept=".yaml,.yml"
          disabled={connected}
          onChange={async (e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (!file) return;
            try {
              if (file.size > 65536)
                throw Error("Choose a YAML file up to 64 KiB.");
              const source = new TextDecoder("utf-8", { fatal: true }).decode(
                await file.arrayBuffer(),
              );
              set("yaml", source);
              report("");
            } catch (e) {
              report(String(e));
            }
          }}
        />
      </label>
      <small>
        {issue ||
          "Saved in this browser and included in exported workflow JSON."}
      </small>
    </div>
  );
}
