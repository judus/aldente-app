import { latest, ref } from "../compositions/compositionLibrary.js";
import { useId, useRef, useState } from "react";
import {
  Boxes,
  ChevronRight,
  FileCode2,
  Upload,
  FileText,
  Palette,
  Plus,
  Printer,
  Search,
  Waves,
} from "lucide-react";
import type { CableDrop } from "@maduser/aldente-app/editor";
import { catalog, describe, editor, sourceName } from "../host/host.js";
import { type Project } from "@maduser/aldente-app/graph";
import type { Session } from "../graph/useProject.js";

const icons = {
  text: FileText,
  palette: Palette,
  waves: Waves,
  print: Printer,
};
type Choice = {
  group: string;
  type: string;
  name: string;
  port?: string;
  detail?: string;
};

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
  function append(
    type: string,
    name: string,
    info: ReturnType<typeof spec>,
    group: string,
  ) {
    if (!drop) {
      items.push({ type, name, group });
      return;
    }
    const sockets = candidates(s.graph, drop.origin, drop.direction, info);
    for (const [i, socket] of sockets.entries()) {
      const detail =
        sockets.length > 1 ? socket.label + " · " + (i + 1) : socket.label;
      items.push({ type, name, group, port: socket.id, detail });
    }
  }
  for (const [type, info] of Object.entries(catalog))
    append(type, info.title, info, info.category);
  for (const d of s.doc.definitions)
    if (!blocked.has(d.id) && !s.locked.has(d.id))
      append(d.id, d.name, spec(d.id), "Local compositions");
  for (const r of latest(s.library))
    append(
      ref(r),
      r.name + " · v" + r.version,
      describe(r.bundle).spec(r.entry),
      "Shared · " + r.category,
    );
  return items;
}

export function NodePicker({
  s,
  add,
  drop,
  edit,
  browse = false,
}: {
  s: Session;
  add: (type: string, port?: string) => void;
  drop?: CableDrop | undefined;
  edit?: (name: string | File) => void;
  browse?: boolean;
}) {
  const upload = useRef<HTMLInputElement>(null);
  const [query, search] = useState("");
  const [index, highlight] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const nodes = choices(s, drop).filter((n) =>
    (n.name + " " + (n.detail ?? "") + " " + n.group)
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
      {editor && edit && (
        <div className="node-sources">
          <button onClick={() => edit("")}>
            <FileCode2 />
            New {editor.language} node
          </button>
          {editor.language === "TypeScript" && (
            <>
              <input
                aria-label="Import TypeScript file"
                ref={upload}
                type="file"
                hidden
                accept=".ts"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) edit(file);
                }}
              />
              <button
                title="Import TypeScript node"
                aria-label="Import TypeScript node"
                onClick={() => upload.current?.click()}
              >
                <Upload />
              </button>
            </>
          )}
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
            list.current?.scrollTo(0, 0);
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
          const local =
            !Object.hasOwn(catalog, n.type) && !n.type.startsWith("shared:");
          const file = sourceName(n.type);
          const Icon = icons[n.type as keyof typeof icons] ?? Boxes;
          const previous = nodes[i - 1];
          return (
            <div key={n.type + ":" + (n.port ?? "")}>
              {previous?.group !== n.group && <h4>{n.group}</h4>}
              <div className="entry" onMouseMove={() => highlight(i)}>
                <button
                  id={id + "-" + i}
                  className={i === cursor ? "current" : ""}
                  draggable={browse}
                  onDragStart={(e) =>
                    e.dataTransfer.setData("application/aldente", n.type)
                  }
                  onClick={() => add(n.type, n.port)}
                >
                  <Icon size={17} />
                  <span>{n.name}</span>
                  {n.detail ? <small>{n.detail}</small> : <Plus size={15} />}
                </button>
                {editor && edit && file && (
                  <button
                    aria-label={"Edit " + file + "." + editor.extension}
                    title={"Edit " + editor.language + " source"}
                    onClick={() => edit(file)}
                  >
                    <FileCode2 size={16} />
                  </button>
                )}
                {browse && local && (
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
