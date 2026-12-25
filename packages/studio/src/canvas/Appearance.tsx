import { Palette } from "lucide-react";
import { useState } from "react";
import { Modal } from "../shared/Modal.js";
import type { Session } from "../graph/useProject.js";
import { find } from "@maduser/aldente-app/graph";
import { describe } from "../host/host.js";

const colours = [
  "#34496a",
  "#245961",
  "#32614a",
  "#74582b",
  "#894744",
  "#68416b",
  "#44407a",
  "#494f5a",
];
export function Appearance({ s }: { s: Session }) {
  const [open, set] = useState(false);
  return (
    <>
      <button title="Node appearance" onClick={() => set(true)}>
        <Palette />
      </button>
      {open && (
        <AppearanceForm key={s.ids.join(".")} s={s} close={() => set(false)} />
      )}
    </>
  );
}
function AppearanceForm({ s, close }: { s: Session; close: () => void }) {
  const nodes = s.ids.map((id) => find(s.graph, id));
  const one = nodes.length === 1 ? nodes[0] : undefined;
  const [title, name] = useState(one?.title ?? "");
  const [tint, change] = useState<string | null | undefined>(
    nodes.every((n) => n.tint === nodes[0]?.tint) ? nodes[0]?.tint : undefined,
  );
  return (
    <Modal
      title={one ? "Node appearance" : "Tint" + " " + nodes.length + " nodes"}
      close={close}
    >
      <form
        className="appearance"
        onSubmit={(e) => {
          e.preventDefault();
          if (
            nodes.some(
              (n) =>
                (one && title.trim() !== (one.title ?? "")) ||
                (tint !== undefined && n.tint !== (tint ?? undefined)),
            ) &&
            !s.edit((g) => {
              for (const id of s.ids) {
                const n = find(g, id);
                if (one) {
                  if (title.trim()) n.title = title.trim();
                  else delete n.title;
                }
                if (tint === null) delete n.tint;
                else if (tint) n.tint = tint;
              }
            })
          )
            return;
          close();
        }}
      >
        {one && (
          <label>
            Instance title
            <input
              maxLength={80}
              placeholder={describe(s.doc).spec(one.type).title}
              value={title}
              onChange={(e) => name(e.target.value)}
            />
          </label>
        )}
        <div className="tint-row">
          {colours.map((c) => (
            <button
              type="button"
              key={c}
              aria-pressed={c === tint}
              title={"Tint " + c}
              style={{ background: c }}
              onClick={() => change(c)}
            />
          ))}
        </div>
        <label>
          Custom tint
          <input
            type="color"
            value={tint ?? "#34496a"}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <div>
          <button
            type="button"
            onClick={() => {
              change(null);
              name("");
            }}
          >
            Reset to defaults
          </button>
          <button className="run" type="submit">
            Apply
          </button>
        </div>
      </form>
    </Modal>
  );
}
