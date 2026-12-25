import { AnnotationInspector } from "../canvas/Annotations.js";
import { RoutingControls } from "./Routing.js";
import { VersionInspector } from "../compositions/CompositionUI.js";
import { Boxes } from "lucide-react";
import { describe } from "../host/host.js";
import { same } from "@maduser/aldente-app/compositions";
import { definition, find } from "@maduser/aldente-app/graph";
import { Controls } from "./Controls.js";
import { expose } from "../graph/document.js";
import type { Session } from "../graph/useProject.js";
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
      {s.missing.has(node.type) && (
        <>
          <p className="missing-type">Missing node implementation</p>
          <p>
            Install <code>{node.type}</code> in this project and reload Studio,
            or replace the node.
          </p>
          {Object.keys(node.values).length > 0 && (
            <>
              <h4>Stored values</h4>
              <pre className="stored-values">
                {JSON.stringify(node.values, null, 2)}
              </pre>
            </>
          )}
        </>
      )}
      <Controls
        spec={info}
        graph={s.graph}
        id={id}
        v={values(node)}
        set={(key, value) => s.setValue(id, key, value)}
      />
      <RoutingControls s={s} node={node} spec={info} />
      {s.doc.definitions.some((d) => d.id === node.type) && (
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
                ? [
                    ...info.controls.map((c) => ({
                      id: c.key,
                      label: c.label,
                    })),
                    ...d.parameters
                      .filter(
                        (b) =>
                          b.target.node === id &&
                          (s.missing.has(node.type) ||
                            info.unresolvedParameters?.includes(b.target.port)),
                      )
                      .map(({ target }) => ({
                        id: target.port,
                        label: target.port,
                      })),
                  ]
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
