import { Settings } from "./Settings.js";
import { useShortcuts, hint, keys, formatKey } from "./shortcuts.js";
import { AutoArrange } from "./AutoArrange.js";
import { SceneTools, createFrame } from "./Annotations.js";
import { Appearance } from "./Appearance.js";
import { useCanvasKeys } from "./useCanvasKeys.js";
import { CompositionLibrary, PublishDialog } from "./CompositionUI.js";
import { install, ref, availableUpdate } from "./compositionLibrary.js";
import "./compositionLibrary.css";
import { Modal } from "./Modal.js";
import {
  Tabs,
  WorkflowActions,
  WorkflowBrowser,
  WorkflowPrompt,
} from "./WorkflowUI.js";
import type { WorkflowStorage } from "./workflowStorage.js";
import { useWorkflows } from "./useWorkflows.js";
import { dirty, message } from "./workflows.js";
import { WorkflowInterface, QueueOptions } from "./WorkflowInterface.js";
import { Results, TargetWarning } from "./Results.js";
import { readWorkflow } from "./recovery.js";
import { RunBar, RunPanel } from "./RunPanel.js";
import { useQueue } from "./useQueue.js";
import { useRuns } from "./useRuns.js";
import { lazy, Suspense, useRef, useState, useReducer } from "react";
import {
  Settings2,
  FileCode2,
  FolderOpen,
  ListOrdered,
  Plug,
  Pause,
  Library,
  Upload,
  Unlink,
  ArrowUpCircle,
  Boxes,
  Box,
  ChevronRight,
  CircleHelp,
  Copy,
  Scissors,
  ClipboardCopy,
  ClipboardPaste,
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
} from "lucide-react";
import {
  ArrangeTools,
  LayoutTools,
  useLayoutPreferences,
} from "./LayoutTools.js";
import {
  snapPoint,
  type CableDrop,
  type EditorAPI,
  type Point,
} from "@werft/graph-web";
import { demo, editor, sourceName, server, catalog } from "./host.js";
import { definition, find } from "@werft/graph-model";
import { NodePicker } from "./NodePicker.js";
import { Canvas, cardWidth } from "./Canvas.js";
import {
  copySelection,
  duplicate,
  pasteSelection,
  placement,
  type SelectionClip,
} from "./selection.js";
import { connect, compose, empty, items, remove, unpack } from "./document.js";
import { loopMembers, loopType, isLoop } from "./loops.js";
import { block } from "./blocks.js";
import { download } from "./download.js";
import { Output, Inspector, Help } from "./Panels.js";
import { useProject } from "./useProject.js";
const SourceEditor = lazy(() => import("./SourceEditor.js"));
type Panel =
  | "Saved files"
  | "Run queue"
  | "Workflow interface"
  | "Composition library"
  | "Node library"
  | "Outputs"
  | "Guide"
  | "Workflow";
type ClipboardAction = "cut" | "copy";
type Menu = {
  screen: Point;
  at: Point;
  ids: string[];
  target?: string;
  drop?: CableDrop;
  centered?: boolean;
};
export function Studio({ storage }: { storage: WorkflowStorage }) {
  const w = useWorkflows(storage);
  const s = useProject(w);
  const [inspector, showInspector] = useState(false);
  const shortcuts = useShortcuts();
  const [settings, openSettings] = useState(false);
  const preferences = useLayoutPreferences();
  const { layout } = preferences;
  const [panel, setPanel] = useState<Panel>();
  const [menu, popup] = useState<Menu>();
  const [source, editSource] = useState<string>();
  function openSource(name: string) {
    popup(undefined);
    editSource(name);
  }
  const [publishing, publish] = useState<string>();
  const [group, composeIds] = useState<string[]>();
  const q = useQueue(w, s.report, () => setPanel("Run queue"));
  const poster = useRuns(w, s.report, () => setPanel("Outputs"));
  const { outputs, clear } = server ? q : poster;
  const { run, busy } = poster;
  const [preview, view] = useState<number>();

  const [, refreshView] = useReducer((revision: number) => revision + 1, 0);
  const [epoch, reset] = useState(0);
  const api = useRef<EditorAPI | null>(null);

  const [clip, setClip] = useState<
    SelectionClip & { action: ClipboardAction }
  >();
  const pointer = useRef<Point | null>(null);
  const sceneId = w.active.id + ":" + s.key;
  const canvas = useRef<HTMLDivElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const setApi = useRef((v: EditorAPI) => {
    api.current = v;
  });
  const active = menu?.ids ?? s.ids;
  const selectedNodes = s.graph.nodes.filter((n) => active.includes(n.id));
  const onlyNodes = selectedNodes.length === active.length;
  const single =
    active.length === 1 && active[0] ? selectedNodes[0] : undefined;
  const target =
    menu?.target && s.graph.nodes.find((n) => n.id === menu.target);
  const editable = single && sourceName(single.type);
  const instance =
    single && !Object.hasOwn(catalog, single.type) ? single : undefined;
  const link = instance
    ? definition(s.doc, instance.type).publication
    : undefined;
  const upgrade = instance && availableUpdate(s.library, instance.type, link);
  function startPublish(type: string) {
    popup(undefined);
    s.report("");
    publish(type);
  }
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
    n.position = placement(s.graph, n.position, layout);
    s.edit((g, d) => {
      if (type.startsWith("shared:")) {
        const release = s.library.find((r) => ref(r) === type);
        if (!release) throw Error("Unknown library version");
        n.type = install(d, release);
      } else if (s.locked.has(type))
        throw Error("Choose a version from the library.");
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
    popup({ screen: point, at, ids, ...(id ? { target: id } : {}) });
  }
  function removeNodes() {
    s.edit((_, d) => remove(d, s.key, active));
    popup(undefined);
  }
  function capture(action: ClipboardAction) {
    popup(undefined);
    try {
      const bounds = api.current?.bounds() ?? [];
      const next = copySelection(s.doc, s.graph, active, sceneId, bounds);
      if (action === "cut") {
        // Remove exactly what will be pasted, including a frame's members.
        // Keep the previous clipboard if the document rejects the edit.
        const ids = items(next.source).map((item) => item.id);
        if (
          !s.edit((_, d) => remove(d, s.key, ids), {
            failure: "Could not cut selection. ",
          })
        )
          return;
      }
      setClip({ ...next, action });
      s.report("");
    } catch (error) {
      s.report(message(error));
    }
  }
  function paste() {
    const at =
      menu?.at ?? api.current?.toGraph(pointer.current ?? screenCenter());
    if (!clip || !at) return;
    popup(undefined);
    s.edit((g, d) => pasteSelection(d, g, clip, sceneId, at, layout), {
      failure: "Could not paste selection. ",
    });
  }
  function duplicateSelection() {
    s.edit((g) => duplicate(g, active, snapPoint({ x: 45, y: 55 }, layout)));
    popup(undefined);
  }
  function collapseLoop(id: string) {
    popup(undefined);
    try {
      const members = loopMembers(s.graph, id);
      s.select(members);
      composeIds(members);
    } catch (error) {
      s.report(message(error));
    }
  }
  function groupNodes() {
    composeIds(active);
    popup(undefined);
  }
  function inspect(id: string) {
    s.select([id]);
    showInspector(true);
    popup(undefined);
  }
  function exportJSON() {
    download(
      JSON.stringify(s.doc),
      w.active.name + ".json",
      "application/json",
    );
  }
  function resetScene() {
    s.replace(
      demo
        ? demo.initial()
        : { format: 1, root: { nodes: [], cables: [] }, definitions: [] },
    );
    s.views.clear();
    reset((x) => x + 1);
    setPanel(undefined);
    popup(undefined);
  }
  function history(redo = false) {
    popup(undefined);
    s.history(redo);
  }
  function toggleInspector() {
    showInspector(!inspector);
  }
  useCanvasKeys(
    shortcuts.map,
    {
      save: () => {
        popup(undefined);
        w.request("Save");
      },
      saveAs: () => {
        popup(undefined);
        w.request("Save As");
      },
      newWorkflow: () => {
        popup(undefined);
        w.add();
      },
      undo: () => history(),
      redo: () => history(true),
      search: searchNodes,
      fit: () => api.current?.fitSelection(),
      snap: () => preferences.update({ snap: !layout.snap }),
      grid: () => preferences.update({ grid: !layout.grid }),
      guides: () => preferences.update({ guides: !layout.guides }),
      inspector: toggleInspector,
      selectAll: () => {
        popup(undefined);
        window.getSelection()?.removeAllRanges();
        s.select(items(s.graph).map((item) => item.id));
      },
      cut: active.length ? () => capture("cut") : undefined,
      copy: active.length ? () => capture("copy") : undefined,
      paste: clip ? paste : undefined,
      duplicate: active.length ? duplicateSelection : undefined,
      compose: selectedNodes.length ? groupNodes : undefined,
      remove: active.length ? removeNodes : undefined,
    },
    () => {
      popup(undefined);
      s.report("");
    },
  );
  const tools = [
    [Box, "Node library"],
    [Images, "Outputs"],
    ...(server
      ? ([
          [FolderOpen, "Saved files"],
          [Plug, "Workflow interface"],
          [ListOrdered, "Run queue"],
        ] as const)
      : []),
    [PanelLeft, "Workflow"],
    [Library, "Composition library"],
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
          <strong>WERFT</strong> {server ? "Studio" : "Graph"}
        </div>
        <Tabs w={w} />
        <div className="actions">
          <button title="Undo" disabled={!s.canUndo} onClick={() => history()}>
            <Undo2 />
          </button>
          <button
            title="Redo"
            disabled={!s.canRedo}
            onClick={() => history(true)}
          >
            <Redo2 />
          </button>
          <WorkflowActions w={w} shortcuts={shortcuts.map} />
          <button
            className="add"
            onClick={() => toggle("Node library")}
            aria-label="Add node"
            title={hint(shortcuts.map, "search", "Add node")}
          >
            <Plus />
            <span>Add node</span>
          </button>
          {server ? (
            <RunBar q={q} w={w} />
          ) : (
            <button className="run" disabled={busy} onClick={run}>
              <Play size={15} fill="currentColor" />
              {busy ? "Running…" : "Run"}
            </button>
          )}
          <button
            className="inspector-toggle"
            title="Inspector"
            aria-label="Inspector"
            aria-pressed={inspector}
            onClick={toggleInspector}
          >
            <SlidersHorizontal />
          </button>
        </div>
      </header>
      {s.path.length > 0 && (
        <nav className="crumbs">
          <button onClick={() => s.go([])}>{w.active.name}</button>
          {s.path.map((id, i) => (
            <span key={id}>
              <ChevronRight size={14} />
              <button onClick={() => s.go(s.path.slice(0, i + 1))}>
                {definition(s.doc, id).name}
              </button>
            </span>
          ))}
        </nav>
      )}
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
              {label === "Run queue" &&
                q.rows.some(
                  (r) =>
                    r.status === "paused" ||
                    r.status === "queued" ||
                    r.status === "running",
                ) && <i />}
            </button>
          ))}
          <button
            title="Settings"
            aria-label="Settings"
            onClick={() => openSettings(true)}
          >
            <Settings2 />
            {shortcuts.warning && <i />}
          </button>
        </aside>
        {panel && (
          <aside className="panel">
            <div className="heading">
              {panel === "Workflow" ? "Workflows" : panel}
              <button
                aria-label="Close panel"
                onClick={() => setPanel(undefined)}
              >
                <X size={17} />
              </button>
            </div>
            {panel === "Node library" && (
              <NodePicker
                browse
                edit={openSource}
                s={s}
                add={(type) => add(type)}
              />
            )}
            {panel === "Composition library" && (
              <CompositionLibrary
                s={s}
                publish={startPublish}
                add={(type) => add(type)}
              />
            )}
            {panel === "Run queue" && <RunPanel q={q} w={w} s={s} />}
            {panel === "Workflow interface" && (
              <WorkflowInterface key={w.active.id} s={s} w={w} />
            )}
            {panel === "Saved files" && (
              <Results w={w} opened={() => setPanel(undefined)} />
            )}
            {panel === "Guide" && <Help shortcuts={shortcuts.map} />}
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
                <p>
                  {server
                    ? "Expose a workflow output or connect an Output text node."
                    : "Run a workflow to collect its outputs here."}
                </p>
              ))}
            {panel === "Workflow" && (
              <WorkflowBrowser
                w={w}
                upload={() => upload.current?.click()}
                download={exportJSON}
                reset={resetScene}
              />
            )}
          </aside>
        )}
        <div
          className="canvas"
          ref={canvas}
          onPointerMoveCapture={(e) => {
            pointer.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerLeave={() => {
            pointer.current = null;
          }}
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
            key={w.active.id + ":" + epoch + ":" + s.key}
            session={s}
            queue={q}
            layout={layout}
            api={setApi.current}
            view={s.views.get(s.key)}
            onView={(v) => {
              s.views.set(s.key, v);
              refreshView();
            }}
            inspect={inspect}
            menu={openMenu}
            add={(at, screen) => popup({ screen, at, ids: [] })}
            drop={(drop) =>
              popup({ screen: drop.screen, at: drop.position, ids: [], drop })
            }
          />
          {empty(s.graph) && (
            <button className="empty" onClick={() => toggle("Node library")}>
              <Plus />
              Add your first node
            </button>
          )}
          {!!s.ids.length && !menu && (
            <div className="floating selected-tools">
              <button
                disabled={!selectedNodes.length}
                title="Create composition"
                onClick={groupNodes}
              >
                <Boxes />
                Compose
              </button>
              {onlyNodes && s.ids.length > 1 && (
                <ArrangeTools
                  count={s.ids.length}
                  arrange={(action) => api.current?.arrange(action)}
                />
              )}
              {onlyNodes ? (
                <>
                  <Appearance s={s} />
                  <button
                    title="Frame selection"
                    onClick={() => createFrame(s, api.current)}
                  >
                    Frame
                  </button>
                </>
              ) : (
                <button
                  disabled={s.ids.length !== 1}
                  onClick={() => showInspector(true)}
                >
                  Edit
                </button>
              )}
              <button title="Duplicate" onClick={duplicateSelection}>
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
            <span>{Math.round(100 * (s.views.get(s.key)?.zoom ?? 1))}%</span>
            <button title="Zoom in" onClick={() => api.current?.zoom(1.25)}>
              <Plus />
            </button>
            <button title="Fit graph" onClick={() => api.current?.fit()}>
              <Maximize />
            </button>
            <LayoutTools {...preferences} shortcuts={shortcuts.map} />
            <AutoArrange api={api} s={s} />
            <SceneTools
              s={s}
              api={api}
              addNote={() => {
                const p = api.current?.toGraph(screenCenter());
                if (!p) return;
                const id = crypto.randomUUID();
                if (
                  s.edit((g) => {
                    (g.annotations ??= []).push({
                      id,
                      position: { x: p.x - 120, y: p.y - 50 },
                      kind: "note",
                      text: "",
                      tint: "#765722",
                    });
                    return [id];
                  })
                )
                  showInspector(true);
              }}
            />
          </div>
        </div>
        {inspector && (
          <aside className="panel inspector" aria-label="Node properties">
            <div className="heading">
              Inspector
              <button
                aria-label="Close inspector"
                onClick={() => showInspector(false)}
              >
                <X size={17} />
              </button>
            </div>
            <Inspector s={s} publish={startPublish} />
          </aside>
        )}
      </div>
      <footer>
        <b>
          {s.graph.nodes.length} {s.graph.nodes.length === 1 ? "node" : "nodes"}
        </b>
        <b>
          {s.graph.cables.length}{" "}
          {s.graph.cables.length === 1 ? "cable" : "cables"}
        </b>
        {clip && (
          <span role="status" title="Studio clipboard">
            {clip.source.nodes.length + clip.source.annotations.length}{" "}
            {clip.action === "cut" ? "cut" : "copied"}
          </span>
        )}
        <TargetWarning
          doc={s.doc}
          footer
          fitKeys={keys(shortcuts.map, "fit").map(formatKey).join(" or ")}
          revision={q.rows
            .filter((item) => item.workflow === w.active.id)
            .map((item) => item.id + item.status)
            .join(",")}
        />
        <small>
          {w.issue
            ? "Storage error"
            : w.pending
              ? "Saving…"
              : !storage.persisted
                ? "Unsaved"
                : dirty(w.active)
                  ? server
                    ? "Draft on server"
                    : "Draft stored locally"
                  : server
                    ? "Saved on server"
                    : "Saved locally"}
        </small>
      </footer>
      {menu?.centered && (
        <Modal title="Add node" close={() => popup(undefined)}>
          <NodePicker edit={openSource} s={s} add={add} />
        </Modal>
      )}
      {q.dialog && <QueueOptions key={w.active.id} s={s} q={q} />}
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
              {target && target.type === loopType && (
                <button onClick={() => collapseLoop(target.id)}>
                  <Boxes /> Collapse loop into composition
                </button>
              )}
              {single && server && !instance && (
                <button
                  onClick={() => {
                    s.edit((g) => {
                      const node = find(g, single.id);
                      if (node.onError) {
                        if (
                          g.cables.some(
                            (c) =>
                              c.from.node === node.id &&
                              c.from.port === "onError",
                          )
                        )
                          throw Error("Disconnect onError before hiding it.");
                        delete node.onError;
                      } else node.onError = true;
                    });
                    popup(undefined);
                  }}
                >
                  <Plug />
                  {single.onError ? "Hide onError" : "Show onError"}
                </button>
              )}
              {single && server && s.placed && (
                <button
                  onClick={() => {
                    q.toggle(s.address(single.id), "before");
                    popup(undefined);
                  }}
                >
                  <Pause />
                  {q.points[s.address(single.id)] === "before"
                    ? "Remove breakpoint"
                    : "Pause before execution"}
                </button>
              )}
              {editor && editable && (
                <button onClick={() => openSource(editable)}>
                  <FileCode2 />
                  Edit PHP source
                </button>
              )}
              {instance && (
                <>
                  {link ? (
                    <>
                      <button onClick={() => inspect(instance.id)}>
                        <Boxes />
                        Versions · v{link.version}
                      </button>
                      {upgrade && (
                        <button
                          onClick={() => {
                            s.updateVersion(instance.id, upgrade);
                            popup(undefined);
                          }}
                        >
                          <ArrowUpCircle />
                          Update to v{upgrade.version}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          s.makeLocal(instance.id);
                          popup(undefined);
                        }}
                      >
                        <Unlink />
                        Make local
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          s.open(instance.type, instance.id);
                          popup(undefined);
                        }}
                      >
                        <Boxes />
                        Edit composition
                      </button>
                      <button onClick={() => startPublish(instance.type)}>
                        <Upload />
                        Save to composition library
                      </button>
                    </>
                  )}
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
                    {isLoop(definition(s.doc, instance.type).graph)
                      ? "Expand loop"
                      : "Expand instance"}
                  </button>
                </>
              )}
              <button disabled={!selectedNodes.length} onClick={groupNodes}>
                <Boxes />
                Create composition
              </button>
              <button
                onClick={() => capture("cut")}
                title={hint(shortcuts.map, "cut", "Cut selection")}
              >
                <Scissors /> Cut
              </button>
              <button
                onClick={() => capture("copy")}
                title={hint(shortcuts.map, "copy", "Copy selection")}
              >
                <ClipboardCopy /> Copy
              </button>
              <button onClick={duplicateSelection}>
                <Copy />
                Duplicate
              </button>
              <button onClick={removeNodes}>
                <Trash2 />
                Remove
              </button>
            </>
          ) : (
            <>
              {clip && !menu.drop && (
                <button
                  onClick={paste}
                  title={hint(shortcuts.map, "paste", "Paste selection")}
                >
                  <ClipboardPaste /> Paste here
                </button>
              )}
              <NodePicker s={s} add={add} drop={menu.drop} />
            </>
          )}
        </div>
      )}
      {settings && (
        <Settings
          layout={preferences}
          shortcuts={shortcuts}
          close={() => openSettings(false)}
        />
      )}
      {editor && source !== undefined && (
        <Suspense
          fallback={
            <Modal title="Opening editor" close={() => editSource(undefined)}>
              Loading PHP support…
            </Modal>
          }
        >
          <SourceEditor
            client={editor}
            name={source}
            close={() => editSource(undefined)}
            add={(type) => {
              editSource(undefined);
              add(type);
            }}
          />
        </Suspense>
      )}
      {publishing && (
        <PublishDialog
          w={w}
          type={publishing}
          close={() => publish(undefined)}
          published={() => {
            publish(undefined);
            setPanel("Composition library");
          }}
        />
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
      {w.prompt && <WorkflowPrompt w={w} {...w.prompt} />}
      {(w.issue || s.error) && !group && !w.prompt && (
        <div className="notice" role="alert">
          {s.error ||
            (server ? "Server save failed. " : "Browser save failed. ") +
              w.issue}
          {s.error ? (
            <button title="Dismiss" onClick={() => s.report("")}>
              <X />
            </button>
          ) : (
            <button onClick={w.retry}>Retry</button>
          )}
        </div>
      )}
      <input
        type="file"
        ref={upload}
        hidden
        accept={
          server
            ? "application/json,.json,image/png,.png"
            : "application/json,.json"
        }
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file)
            try {
              const { data, inputs } = await readWorkflow(
                file,
                !!server && /\.png$/i.test(file.name),
              );
              w.importFile(
                file.name
                  .replace(/(?:\.workflow)?\.(?:png|json)$/i, "")
                  .slice(0, 80),
                data,
                inputs,
              );
              setPanel(undefined);
              popup(undefined);
            } catch (err) {
              s.report(message(err));
            }
        }}
      />
    </main>
  );
}
