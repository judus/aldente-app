import { useRuns } from "./useRuns.js";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Boxes,
  Box,
  ChevronRight,
  CircleHelp,
  Copy,
  Download,
  FilePlus,
  FolderOpen,
  Images,
  Maximize,
  Minus,
  Play,
  Plus,
  Redo2,
  SlidersHorizontal,
  Trash2,
  Undo2,
  UnfoldVertical,
  X,
  PanelLeft,
  RotateCcw,
} from "lucide-react";
import type { CableDrop, EditorAPI, Point, Viewport } from "@werft/graph-web";
import { catalog, definition, find, workflowBytes } from "@werft/poster-engine";
import { NodePicker } from "./NodePicker.js";
import { Canvas, cardWidth } from "./Canvas.js";
import {
  connect,
  block,
  compose,
  duplicate,
  initial,
  remove,
  unpack,
} from "./document.js";
import { Output, Inspector, Help, download } from "./Panels.js";
import { useProject, message } from "./useProject.js";
type Panel = "Node library" | "Inspector" | "Outputs" | "Guide" | "Workflow";
type Menu = {
  screen: Point;
  at: Point;
  ids: string[];
  drop?: CableDrop;
  centered?: boolean;
};
function Modal({
  children,
  close,
  title,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    d?.querySelector("input")?.focus();
    return () => d?.close();
  }, []);
  return (
    <dialog aria-label={title} ref={ref} onCancel={close}>
      <div className="heading">
        {title}
        <button onClick={close} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Studio() {
  const s = useProject();
  const [panel, setPanel] = useState<Panel>();
  const [menu, popup] = useState<Menu>();
  const [group, composeIds] = useState<string[]>();
  const { outputs, run, busy, clear } = useRuns(s.doc, s.report, () =>
    setPanel("Outputs"),
  );
  const [preview, view] = useState<number>();

  const [zoom, changeZoom] = useState(1);
  const [epoch, reset] = useState(0);
  const api = useRef<EditorAPI | null>(null);
  const views = useRef(new Map<string, Viewport>());
  const canvas = useRef<HTMLDivElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const setApi = useRef((v: EditorAPI) => {
    api.current = v;
  });
  const active = menu?.ids ?? s.ids;
  const single =
    active.length === 1 && active[0] ? find(s.graph, active[0]) : undefined;
  const instance =
    single && !Object.hasOwn(catalog, single.type) ? single : undefined;
  function toggle(p: Panel) {
    setPanel(panel === p ? undefined : p);
    popup(undefined);
  }
  function screenCenter() {
    const box = canvas.current?.getBoundingClientRect();
    if (!box) throw Error("Missing viewport");
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
  function add(type: string, port?: string, at?: Point) {
    const flow = api.current;
    if (!flow) return;
    const center = flow.toGraph(screenCenter());
    const drop = menu?.drop;
    const width = cardWidth(type);
    const position = at ??
      menu?.at ?? { x: center.x - width / 2, y: center.y - 90 };
    const n = block(type, { ...position });
    if (drop) {
      // Place the new node on the free end of the wire. Keep the header reachable near pane edges.
      if (drop.direction === "input") n.position.x -= width;
      n.position.y -= 55;
      const rect = canvas.current?.getBoundingClientRect();
      if (rect) {
        const min = flow.toGraph({ x: rect.left + 8, y: rect.top + 8 });
        const max = flow.toGraph({ x: rect.right - 8, y: rect.bottom - 8 });
        n.position.x = Math.max(min.x, Math.min(max.x - width, n.position.x));
        n.position.y = Math.max(min.y, Math.min(max.y - 100, n.position.y));
      }
    } else if (menu?.centered) {
      n.position.x -= width / 2;
      n.position.y -= 90;
    }
    while (
      s.graph.nodes.some(
        (a) =>
          Math.abs(n.position.x - a.position.x) < 16 &&
          Math.abs(n.position.y - a.position.y) < 16,
      )
    ) {
      n.position.x += 36;
      n.position.y += 36;
    }
    s.edit((g) => {
      g.nodes.push(n);
      if (drop) {
        if (!port) throw Error("Select a matching socket");
        const end = { node: n.id, port };
        connect(
          g,
          drop.direction === "input"
            ? { from: end, to: drop.origin }
            : { from: drop.origin, to: end },
        );
      }
      return [n.id];
    });
    popup(undefined);
  }
  function searchNodes() {
    const screen = screenCenter();
    const at = api.current?.toGraph(screen);
    if (at) popup({ screen, at, ids: [], centered: true });
  }
  function openMenu(point: Point, id?: string) {
    const ids = id ? (s.ids.includes(id) ? s.ids : [id]) : [];
    const at = api.current?.toGraph(point);
    if (!at) return;
    s.select(ids);
    popup({ screen: point, at, ids });
  }
  function removeNodes() {
    s.edit((g) => {
      remove(g, active);
      return [];
    });
    popup(undefined);
  }
  function copy() {
    s.edit((g) => duplicate(g, active));
    popup(undefined);
  }
  function groupNodes() {
    composeIds(active);
    popup(undefined);
  }
  function inspect(id: string) {
    s.select([id]);
    setPanel("Inspector");
    popup(undefined);
  }
  function save() {
    download(JSON.stringify(s.doc), "north-atlantic.json", "application/json");
  }
  function replace(raw: unknown) {
    s.replace(raw);
    views.current.clear();
    reset((x) => x + 1);
    setPanel(undefined);
    popup(undefined);
  }
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (group || preview !== undefined) return;
      if (e.key === "Escape") {
        popup(undefined);
        s.report("");
        return;
      }
      if (
        e.target instanceof Element &&
        e.target.closest("input,textarea,select,[contenteditable=true]")
      )
        return;
      if (menu?.centered) return;
      const mod = e.ctrlKey || e.metaKey;
      if (
        (mod && e.key.toLowerCase() === "k") ||
        (!mod &&
          !e.altKey &&
          e.code === "Space" &&
          !(e.target instanceof Element && e.target.closest("button,a")))
      ) {
        e.preventDefault();
        if (!e.repeat) searchNodes();
        return;
      }
      switch (e.key.toLowerCase()) {
        case "z":
          if (mod) {
            e.preventDefault();
            popup(undefined);
            s.history(e.shiftKey);
          }
          break;
        case "s":
          if (mod) {
            e.preventDefault();
            save();
          }
          break;
        case "d":
          if (mod && active.length) {
            e.preventDefault();
            copy();
          }
          break;
        case "g":
          if (mod && active.length) {
            e.preventDefault();
            groupNodes();
          }
          break;
        case "delete":
        case "backspace":
          if (active.length) {
            e.preventDefault();
            removeNodes();
          }
          break;
      }
    }
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  });
  const tools = [
    [Box, "Node library"],
    [SlidersHorizontal, "Inspector"],
    [Images, "Outputs"],
    [PanelLeft, "Workflow"],
    [CircleHelp, "Guide"],
  ] as const;
  return (
    <main
      onPointerDown={(e) => {
        if (!(e.target as Element).closest(".pop, dialog")) popup(undefined);
      }}
    >
      <header className="bar">
        <div className="brand">
          <strong>WERFT</strong> Graph
        </div>
        <nav>
          <button onClick={() => s.go([])}>North Atlantic</button>
          {s.path.map((id, i) => (
            <span key={id}>
              <ChevronRight size={14} />
              <button onClick={() => s.go(s.path.slice(0, i + 1))}>
                {definition(s.doc, id).name}
              </button>
            </span>
          ))}
        </nav>
        <div className="actions">
          <button
            title="Undo"
            disabled={!s.canUndo}
            onClick={() => s.history()}
          >
            <Undo2 />
          </button>
          <button
            title="Redo"
            disabled={!s.canRedo}
            onClick={() => s.history(true)}
          >
            <Redo2 />
          </button>
          <button
            className="add"
            onClick={() => toggle("Node library")}
            aria-label="Add node"
            title="Add node · Space or Ctrl / ⌘ K"
          >
            <Plus />
            <span>Add node</span>
          </button>
          <button className="run" disabled={busy} onClick={run}>
            <Play size={15} fill="currentColor" />
            {busy ? "Running…" : "Run"}
          </button>
        </div>
      </header>
      <div className="desk">
        <aside className="rail">
          {tools.map(([Icon, label]) => (
            <button
              key={label}
              title={label}
              aria-label={label}
              aria-pressed={panel === label}
              onClick={() => toggle(label)}
            >
              <Icon />
              {label === "Outputs" && !!outputs.length && <i />}
            </button>
          ))}
        </aside>
        {panel && (
          <aside className="panel">
            <div className="heading">
              {panel}
              <button
                aria-label="Close panel"
                onClick={() => setPanel(undefined)}
              >
                <X size={17} />
              </button>
            </div>
            {panel === "Node library" && (
              <NodePicker browse s={s} add={(type) => add(type)} />
            )}
            {panel === "Inspector" && <Inspector s={s} />}
            {panel === "Guide" && <Help />}
            {panel === "Outputs" &&
              (outputs.length ? (
                <>
                  <button onClick={clear}>Clear outputs</button>
                  {outputs.map((item, i) => (
                    <Output
                      key={i}
                      item={item}
                      index={outputs.length - i}
                      show={() => view(i)}
                    />
                  ))}
                </>
              ) : (
                <p>Run a workflow to collect its print previews here.</p>
              ))}
            {panel === "Workflow" && (
              <section className="files">
                <button onClick={() => upload.current?.click()}>
                  <FolderOpen />
                  Import JSON
                </button>
                <button onClick={save}>
                  <Download />
                  Export JSON
                </button>
                <button
                  onClick={() =>
                    replace({
                      format: 1,
                      root: { nodes: [], cables: [] },
                      definitions: [],
                    })
                  }
                >
                  <FilePlus />
                  New workflow
                </button>
                <button onClick={() => replace(initial())}>
                  <RotateCcw />
                  Reset scene
                </button>
                <p>
                  Changes are saved in this browser. Export a workflow to keep a
                  portable copy. New, import and reset can be undone.
                </p>
              </section>
            )}
          </aside>
        )}
        <div
          className="canvas"
          ref={canvas}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("application/werft"))
              e.preventDefault();
          }}
          onDrop={(e) => {
            const type = e.dataTransfer.getData("application/werft");
            if (type) {
              e.preventDefault();
              add(
                type,
                undefined,
                api.current?.toGraph({ x: e.clientX, y: e.clientY }),
              );
            }
          }}
        >
          <Canvas
            key={epoch + ":" + s.key}
            session={s}
            api={setApi.current}
            view={views.current.get(s.key)}
            onView={(v) => {
              views.current.set(s.key, v);
              changeZoom(v.zoom);
            }}
            inspect={inspect}
            menu={openMenu}
            add={(at, screen) => popup({ screen, at, ids: [] })}
            drop={(drop) =>
              popup({ screen: drop.screen, at: drop.position, ids: [], drop })
            }
          />
          {!s.graph.nodes.length && (
            <button className="empty" onClick={() => toggle("Node library")}>
              <Plus />
              Add your first node
            </button>
          )}
          {!!s.ids.length && !menu && (
            <div className="floating selected-tools">
              <button title="Create composition" onClick={groupNodes}>
                <Boxes />
                Compose
              </button>
              <button title="Duplicate" onClick={copy}>
                <Copy />
              </button>
              <button title="Remove" onClick={removeNodes}>
                <Trash2 />
              </button>
            </div>
          )}
          <div className="floating camera">
            <button title="Zoom out" onClick={() => api.current?.zoom(0.8)}>
              <Minus />
            </button>
            <span>
              {Math.round(100 * (views.current.get(s.key)?.zoom ?? zoom))}%
            </span>
            <button title="Zoom in" onClick={() => api.current?.zoom(1.25)}>
              <Plus />
            </button>
            <button title="Fit graph" onClick={() => api.current?.fit()}>
              <Maximize />
            </button>
          </div>
        </div>
      </div>
      <footer>
        <b>{s.graph.nodes.length} nodes</b>
        <b>{s.graph.cables.length} cables</b>
        <span>
          Drag to pan　 ·　 Scroll to zoom　 ·　 Shift-drag to select　 ·　
          Right-click an input to unplug
        </span>
        <small>{s.issue ? "Unsaved" : "Saved locally"}</small>
      </footer>
      {menu?.centered && (
        <Modal title="Add node" close={() => popup(undefined)}>
          <NodePicker s={s} add={add} />
        </Modal>
      )}
      {menu && !menu.centered && (
        <div
          className="pop"
          style={{
            left: Math.max(4, Math.min(innerWidth - 277, menu.screen.x)),
            top: Math.max(4, Math.min(innerHeight - 380, menu.screen.y)),
          }}
        >
          {active.length ? (
            <>
              {single && (
                <button onClick={() => inspect(single.id)}>
                  <SlidersHorizontal />
                  Inspect
                </button>
              )}
              {instance && (
                <>
                  <button
                    onClick={() => {
                      s.open(instance.type);
                      popup(undefined);
                    }}
                  >
                    <Boxes />
                    Edit composition
                  </button>
                  <button
                    onClick={() => {
                      s.edit((_, d) => {
                        unpack(d, s.key, instance.id);
                        return [];
                      });
                      popup(undefined);
                    }}
                  >
                    <UnfoldVertical />
                    Expand instance
                  </button>
                </>
              )}
              <button onClick={groupNodes}>
                <Boxes />
                Create composition
              </button>
              <button onClick={copy}>
                <Copy />
                Duplicate
              </button>
              <button onClick={removeNodes}>
                <Trash2 />
                Remove
              </button>
            </>
          ) : (
            <NodePicker s={s} add={add} drop={menu.drop} />
          )}
        </div>
      )}
      {group && (
        <Modal title="Create composition" close={() => composeIds(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("name"),
              ).trim();
              if (s.edit((_, d) => [compose(d, s.key, group, name)]))
                composeIds(undefined);
            }}
          >
            <input
              autoFocus
              name="name"
              aria-label="Composition name"
              required
              maxLength={48}
              pattern=".*\S.*"
              placeholder="Composition name"
            />
            <p>
              Crossing cables become public ports. Edit the shared graph to
              expose more controls.
            </p>
            {s.error && <p role="alert">{s.error}</p>}
            <button className="run">Create</button>
          </form>
        </Modal>
      )}
      {preview !== undefined && outputs[preview] && (
        <Modal title="Output preview" close={() => view(undefined)}>
          <Output item={outputs[preview]} index={outputs.length - preview} />
        </Modal>
      )}
      {(s.issue || s.error) && !group && (
        <div className="notice" role="alert">
          {s.error || s.issue}
          {s.error ? (
            <button title="Dismiss" onClick={() => s.report("")}>
              <X />
            </button>
          ) : (
            <button onClick={s.save}>Overwrite local save</button>
          )}
        </div>
      )}
      <input
        type="file"
        ref={upload}
        hidden
        accept="application/json,.json"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file)
            try {
              if (file.size > workflowBytes)
                throw Error("Workflow exceeds 256 KiB");
              replace(JSON.parse(await file.text()));
            } catch (err) {
              s.report(message(err));
            }
        }}
      />
    </main>
  );
}
