import { useRef, useState } from "react";
import {
  Box,
  Boxes,
  ChevronRight,
  Download,
  FileText,
  Palette,
  Plus,
  Printer,
  Search,
  Waves,
} from "lucide-react";
import { same } from "@werft/graph-web/compositions";
import {
  catalog,
  describe,
  definition,
  values,
  find,
  type Poster as Artwork,
} from "@werft/poster-engine";
import { Controls } from "./Controls.js";
import { expose } from "./document.js";
import { Poster } from "./Poster.js";
import type { Session } from "./useProject.js";
const icons = {
  text: FileText,
  palette: Palette,
  waves: Waves,
  print: Printer,
};
export function Library({
  s,
  add,
}: {
  s: Session;
  add: (type: string) => void;
}) {
  const [query, search] = useState("");
  const nodes = [
    ...Object.entries(catalog).map(([type, c]) => ({
      id: type,
      name: c.title,
    })),
    ...s.doc.definitions,
  ].filter((x) => x.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <label className="search">
        <Search size={16} />
        <input
          autoFocus
          placeholder="Search nodes…"
          aria-label="Search nodes"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && nodes[0]) add(nodes[0].id);
          }}
        />
      </label>
      {!nodes.length && <p>No matching nodes</p>}
      {[true, false].map((native) => {
        const list = nodes.filter(
          (x) => Object.hasOwn(catalog, x.id) === native,
        );
        return list.length ? (
          <section key={String(native)}>
            <h4>{native ? "Poster studio" : "Compositions"}</h4>
            {list.map((n) => {
              const Icon = icons[n.id as keyof typeof icons] ?? Boxes;
              return (
                <div key={n.id} className="entry">
                  <button
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("application/werft", n.id)
                    }
                    onClick={() => add(n.id)}
                  >
                    <Icon size={17} />
                    {n.name}
                    <Plus size={15} />
                  </button>
                  {!native && (
                    <button
                      title="Open definition"
                      onClick={() => s.go([n.id])}
                    >
                      <ChevronRight size={16} />
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        ) : null;
      })}
    </>
  );
}
export function Inspector({ s }: { s: Session }) {
  const id = s.ids.length === 1 ? s.ids[0] : undefined;
  if (!id) return <p>Select one node to edit its properties.</p>;
  const node = find(s.graph, id);
  const info = describe(s.doc).spec(node.type);
  const d = s.key ? definition(s.doc, s.key) : undefined;
  return (
    <>
      <h3>{info.title}</h3>
      <Controls
        list={info.controls}
        v={values(s.doc, node)}
        set={(key, value) => s.setValue(id, key, value)}
      />
      {!Object.hasOwn(catalog, node.type) && (
        <>
          <button onClick={() => s.open(node.type)}>
            <Boxes size={16} /> Edit composition
          </button>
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
export type Result = { id: string; poster: Artwork };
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
        Press Escape to cancel a cable.
      </p>
      <p>
        Double-click empty space to add a node. Right-click a selection to
        compose it. Double-click a composition header to edit its shared
        definition.
      </p>
      <p>
        Use the inspector inside a composition to expose controls. Change their
        values on an instance to override defaults.
      </p>
      <p>
        Delete removes the selection. Use Ctrl / ⌘ with Z to undo, Shift Z to
        redo, D to duplicate, G to compose, or S to export.
      </p>
      <p>
        Run sends the entire document to the configured poster runner. Output
        snapshots are kept for this session.
      </p>
    </>
  );
}
