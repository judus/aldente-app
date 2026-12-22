import { useId, useRef, useState } from "react";
import {
  Boxes,
  ChevronRight,
  FileText,
  Palette,
  Plus,
  Printer,
  Search,
  Waves,
} from "lucide-react";
import type { CableDrop } from "@werft/graph-web";
import { catalog, describe, type Project } from "@werft/poster-engine";
import type { Session } from "./useProject.js";

const icons = {
  text: FileText,
  palette: Palette,
  waves: Waves,
  print: Printer,
};
type Choice = { type: string; name: string; port?: string; detail?: string };

// A definition cannot contain itself, even indirectly through another composition.
function excluded(doc: Project, key: string) {
  const blocked = new Set<string>();
  if (key) {
    blocked.add(key);
    let previous;
    do {
      previous = blocked.size;
      for (const d of doc.definitions)
        if (d.graph.nodes.some((n) => blocked.has(n.type))) blocked.add(d.id);
    } while (blocked.size !== previous);
  }
  return blocked;
}
function choices(s: Session, drop: CableDrop | undefined) {
  const blocked = excluded(s.doc, s.key);
  const { spec, candidates } = describe(s.doc);
  const items: Choice[] = [];
  for (const type of [
    ...Object.keys(catalog),
    ...s.doc.definitions.map((d) => d.id),
  ]) {
    if (blocked.has(type)) continue;
    const name = spec(type).title;
    if (!drop) {
      items.push({ type, name });
      continue;
    }
    const sockets = candidates(s.graph, drop.origin, drop.direction, type);
    for (const [i, socket] of sockets.entries()) {
      const detail =
        sockets.length > 1 ? socket.label + " · " + (i + 1) : socket.label;
      items.push({ type, name, port: socket.id, detail });
    }
  }
  return items;
}

export function NodePicker({
  s,
  add,
  drop,
  browse = false,
}: {
  s: Session;
  add: (type: string, port?: string) => void;
  drop?: CableDrop | undefined;
  browse?: boolean;
}) {
  const [query, search] = useState("");
  const [index, highlight] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const nodes = choices(s, drop).filter((n) =>
    (n.name + " " + (n.detail ?? ""))
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const cursor = Math.min(index, nodes.length - 1);
  const selected = nodes[cursor];
  const origin =
    drop &&
    describe(s.doc).port(
      s.graph,
      drop.origin,
      drop.direction === "input" ? "inputs" : "outputs",
    );
  const replacing =
    drop?.direction === "input" &&
    s.graph.cables.some(
      (c) => c.to.node === drop.origin.node && c.to.port === drop.origin.port,
    );
  return (
    <div className="picker">
      {drop && origin && (
        <div className="direction">
          {drop.direction === "output"
            ? "Connect from"
            : replacing
              ? "Replace source for"
              : "Connect to"}{" "}
          <strong>{origin.label}</strong>
        </div>
      )}
      <label className="search">
        <Search size={16} />
        <input
          autoFocus
          placeholder="Search nodes…"
          aria-label="Search nodes"
          value={query}
          aria-controls={id}
          aria-activedescendant={selected ? id + "-" + cursor : undefined}
          onChange={(e) => {
            search(e.target.value);
            highlight(0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !selected) return;
            if (e.key === "Enter") {
              e.preventDefault();
              add(selected.type, selected.port);
            }
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const next =
                (cursor + (e.key === "ArrowDown" ? 1 : -1) + nodes.length) %
                nodes.length;
              highlight(next);
              list.current
                ?.querySelectorAll(".entry")
                [next]?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
      </label>
      <div ref={list} id={id} className="results">
        {!nodes.length && (
          <p>
            {drop && !query
              ? "No compatible sockets in this graph."
              : "No matching nodes"}
          </p>
        )}
        {nodes.map((n, i) => {
          const native = Object.hasOwn(catalog, n.type);
          const Icon = icons[n.type as keyof typeof icons] ?? Boxes;
          const previous = nodes[i - 1];
          return (
            <div key={n.type + ":" + (n.port ?? "")}>
              {(!previous ||
                native !== Object.hasOwn(catalog, previous.type)) && (
                <h4>{native ? "Poster studio" : "Compositions"}</h4>
              )}
              <div className="entry" onMouseMove={() => highlight(i)}>
                <button
                  id={id + "-" + i}
                  className={i === cursor ? "current" : ""}
                  draggable={browse}
                  onDragStart={(e) =>
                    e.dataTransfer.setData("application/werft", n.type)
                  }
                  onClick={() => add(n.type, n.port)}
                >
                  <Icon size={17} />
                  <span>{n.name}</span>
                  {n.detail ? <small>{n.detail}</small> : <Plus size={15} />}
                </button>
                {browse && !native && (
                  <button
                    title="Open definition"
                    onClick={() => s.go([n.type])}
                  >
                    <ChevronRight size={16} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
