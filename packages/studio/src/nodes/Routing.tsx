import { useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import {
  find,
  type Block,
  type Spec,
  type Route,
} from "@maduser/aldente-app/graph";
import { Modal } from "../shared/Modal.js";
import type { Session } from "../graph/useProject.js";
import "./routing.css";

type Props = { s: Session; node: Block; spec: Spec };
type Routing = NonNullable<Spec["routing"]>;

export function RoutingControls({ s, node, spec }: Props) {
  const [open, show] = useState(false);
  const routing = spec.routing;
  const type = spec.inputs.find((p) => p.variable)?.signal;
  return (
    <>
      {spec.typeOptions && spec.error && (
        <label className="aldente-field nodrag">
          <span>Type</span>
          <select
            aria-label="Socket type"
            value={node.asType ?? ""}
            onChange={(e) => {
              const selection = e.target.value;
              s.edit((g) => {
                const block = find(g, node.id);
                if (selection) block.asType = selection;
                else delete block.asType;
              });
            }}
          >
            <option value="">
              Auto{!node.asType && type && type !== "$T" ? " · " + type : ""}
            </option>
            {spec.typeOptions.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
      {routing && (
        <button className="route-button nodrag" onClick={() => show(true)}>
          <SlidersHorizontal />
          Edit{" "}
          {
            { cases: "cases", inputs: "inputs", map: "mapping" }[routing.kind]
          }{" "}
          <small>{(node.routes ?? routing.rows).length}</small>
        </button>
      )}
      {routing &&
        open &&
        createPortal(
          <Editor
            s={s}
            node={node}
            routing={routing}
            close={() => show(false)}
          />,
          document.body,
        )}
    </>
  );
}
function Editor({
  s,
  node,
  routing,
  close,
}: {
  s: Session;
  node: Block;
  routing: Routing;
  close: () => void;
}) {
  const { kind } = routing;
  const [rows, update] = useState(node.routes ?? routing.rows);
  const [issue, report] = useState("");
  const inputs = kind === "inputs";
  const cases = kind === "cases";
  const title = inputs
    ? "Branch inputs"
    : cases
      ? "Switch cases"
      : "Value mapping";
  const left = inputs || cases ? "Label" : "Key";
  const right = cases ? "Match" : "Value";
  function field(id: string, patch: Partial<Route>) {
    update(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }
  function used(id: string) {
    const endpoint = cases ? "from" : "to";
    if (kind === "map") return false;
    const owner = s.key
      ? s.doc.definitions.find((d) => d.id === s.key)
      : s.doc.interface;
    return (
      s.graph.cables.some(
        (c) => c[endpoint].node === node.id && c[endpoint].port === id,
      ) ||
      owner?.[cases ? "outputs" : "inputs"].some(
        (b) => b.target.node === node.id && b.target.port === id,
      )
    );
  }
  function add() {
    let i = rows.length + 1;
    while (rows.some((r) => r.label === String(i) || r.value === String(i)))
      i++;
    const id = "r_" + crypto.randomUUID().replaceAll("-", "");
    update([...rows, { id, label: String(i), value: inputs ? "" : String(i) }]);
  }
  function apply() {
    const keys = rows.map((r) => (cases ? r.value : r.label));
    if (
      rows.some((r) => !r.label.trim()) ||
      new Set(keys).size !== rows.length
    ) {
      report(
        "Use non-empty labels and unique " +
          (cases ? "matches." : inputs ? "labels." : "keys."),
      );
      return;
    }
    if (
      s.edit((g) => {
        find(g, node.id).routes = rows;
      })
    )
      close();
    else report("Could not apply routes. Check the graph and its bindings.");
  }
  return (
    <Modal title={title} close={close}>
      <form
        className="route-editor"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <p>
          {inputs
            ? "Socket order sets priority for Coalesce and item order for Collect. Disconnect a port before removing it."
            : cases
              ? "Match the selector exactly. Unmatched values use Default."
              : "Match the key exactly. Missing keys use Fallback."}
        </p>
        {rows.map(({ id, label, value }, i) => (
          <div key={id} className="route-row">
            <label>
              {left}
              <input
                required
                maxLength={48}
                aria-label={left + " " + (i + 1)}
                value={label}
                onChange={(e) => field(id, { label: e.target.value })}
              />
            </label>
            {!inputs && (
              <label>
                {right}
                <input
                  maxLength={120}
                  aria-label={right + " " + (i + 1)}
                  value={value}
                  onChange={(e) => field(id, { value: e.target.value })}
                />
              </label>
            )}
            <button
              type="button"
              aria-label={"Move up " + (i + 1)}
              disabled={!i}
              onClick={() => {
                const next = rows.slice();
                next.splice(i, 1);
                next.splice(i - 1, 0, { id, label, value });
                update(next);
              }}
            >
              <ArrowUp />
            </button>
            <button
              type="button"
              disabled={used(id) || rows.length <= (inputs ? 2 : 1)}
              title={
                used(id) ? "Disconnect or unbind this port first" : "Remove"
              }
              aria-label={"Remove row " + (i + 1)}
              onClick={() => update(rows.filter((r) => r.id !== id))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        {issue && <p role="alert">{issue}</p>}
        <div className="route-actions">
          <button type="button" disabled={rows.length >= 32} onClick={add}>
            <Plus />
            Add {inputs ? "input" : cases ? "case" : "row"}
          </button>
          <button type="submit" className="run">
            Apply
          </button>
        </div>
      </form>
    </Modal>
  );
}
