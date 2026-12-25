import { Settings } from "../settings/Settings.js";
import { useShortcuts, hint, keys, formatKey } from "../settings/shortcuts.js";
import { useCanvasKeys } from "../settings/useCanvasKeys.js";
import {
  CompositionLibrary,
  PublishDialog,
} from "../compositions/CompositionUI.js";
import "../compositions/compositionLibrary.css";
import { Modal } from "../shared/Modal.js";
import {
  Tabs,
  WorkflowActions,
  WorkflowBrowser,
  WorkflowPrompt,
} from "../workflows/WorkflowUI.js";
import type { WorkflowStorage } from "../storage/workflowStorage.js";
import { useWorkflows } from "../workflows/useWorkflows.js";
import { message } from "../shared/message.js";
import { dirty } from "../workflows/workflows.js";
import {
  WorkflowInterface,
  QueueOptions,
} from "../workflows/WorkflowInterface.js";
import { Results, TargetWarning } from "../results/Results.js";
import { readWorkflow } from "../results/recovery.js";
import { RunBar, RunPanel } from "../execution/RunPanel.js";
import { useQueue } from "../execution/useQueue.js";
import { LocalPreviews, useBrowserRuns } from "../execution/useBrowserRuns.js";
import { lazy, Suspense, useRef, useState } from "react";
import {
  Settings2,
  FolderOpen,
  ListOrdered,
  Plug,
  Library,
  Box,
  ChevronRight,
  CircleHelp,
  Images,
  Play,
  Plus,
  Redo2,
  SlidersHorizontal,
  Undo2,
  X,
  PanelLeft,
} from "lucide-react";
import { useLayoutPreferences } from "../canvas/LayoutTools.js";
import { demo, editor, server } from "../host/host.js";
import { definition } from "@maduser/aldente-app/graph";
import { NodePicker } from "../nodes/NodePicker.js";
import { compose } from "../graph/document.js";
import { download } from "../shared/download.js";
import { Output } from "../results/Output.js";
import { Inspector } from "../nodes/Inspector.js";
import { Help } from "./Help.js";
import { useProject } from "../graph/useProject.js";
import { useCanvasActions } from "../canvas/useCanvasActions.js";
import { CanvasMenu } from "../canvas/CanvasMenu.js";
import { CanvasWorkspace } from "../canvas/CanvasWorkspace.js";
const SourceEditor = demo
  ? (await import("../source/SourceEditor.js")).default
  : lazy(() => import("../source/SourceEditor.js"));
type Panel =
  | "Saved files"
  | "Run queue"
  | "Workflow interface"
  | "Composition library"
  | "Node library"
  | "Outputs"
  | "Guide"
  | "Workflow";
export function Studio({ storage }: { storage: WorkflowStorage }) {
  const w = useWorkflows(storage);
  const s = useProject(w);
  const [inspector, showInspector] = useState(false);
  const shortcuts = useShortcuts();
  const [settings, openSettings] = useState(false);
  const preferences = useLayoutPreferences();
  const { layout } = preferences;
  const [panel, setPanel] = useState<Panel>();
  const q = useQueue(w, s.report, () => setPanel("Run queue"));
  const browser = useBrowserRuns(w, s.report, () => setPanel("Outputs"));
  const { outputs, clear } = server ? q : browser;
  const { run, running, review } = browser;
  const [preview, view] = useState<number>();

  const [epoch, reset] = useState(0);
  const upload = useRef<HTMLInputElement>(null);
  const actions = useCanvasActions(s, w.active.id, layout, showInspector);
  const {
    api,
    menu,
    popup,
    searchNodes,
    source,
    editSource,
    openSource,
    publishing,
    publish,
    startPublish,
    group,
    composeIds,
    clip,
    add,
  } = actions;
  function toggle(p: Panel) {
    setPanel(panel === p ? undefined : p);
    popup(undefined);
  }
  function exportJSON() {
    download(
      JSON.stringify(s.doc),
      w.active.name + ".aldente.json",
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
      ...actions.shortcuts,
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
          <strong>AlDente</strong> Studio
        </div>
        <Tabs w={w} />
        {demo && <demo.Examples workflows={w} />}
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
            <RunBar q={q} w={w} blocked={s.blocked} />
          ) : running ? (
            <>
              {review ? (
                <button
                  className="run"
                  onClick={browser.resume}
                  title="Approve this run and continue"
                >
                  <Play size={15} />
                  Continue{browser.doc !== w.active.doc ? " original run" : ""}
                </button>
              ) : (
                <span>Running…</span>
              )}
              <button onClick={running.cancel} title="Cancel this run">
                Cancel
              </button>
            </>
          ) : (
            <button
              className="run"
              onClick={run}
              disabled={!!s.blocked}
              title={s.blocked}
            >
              <Play size={15} fill="currentColor" />
              Run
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
                  <button disabled={!server && !!running} onClick={clear}>
                    Clear outputs
                  </button>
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
        <LocalPreviews.Provider value={browser.previews}>
          <CanvasWorkspace
            s={s}
            q={q}
            actions={actions}
            preferences={preferences}
            bindings={shortcuts.map}
            openLibrary={() => toggle("Node library")}
            showInspector={showInspector}
            epoch={epoch}
          />
        </LocalPreviews.Provider>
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
        {s.blocked ? (
          <strong className="missing-summary" role="status" title={s.blocked}>
            {s.blocked}
          </strong>
        ) : (
          <TargetWarning
            doc={s.doc}
            footer
            fitKeys={keys(shortcuts.map, "fit").map(formatKey).join(" or ")}
            revision={q.rows
              .filter((item) => item.workflow === w.active.id)
              .map((item) => item.id + item.status)
              .join(",")}
          />
        )}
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
      <CanvasMenu s={s} q={q} actions={actions} bindings={shortcuts.map} />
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
              Loading editor…
            </Modal>
          }
        >
          <SourceEditor
            client={editor}
            space={w.space}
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
        accept="application/json,.json,image/png,.png"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file)
            try {
              const { data, inputs } = await readWorkflow(
                file,
                /\.png$/i.test(file.name),
              );
              w.importFile(
                file.name
                  .replace(/(?:\.aldente)?\.(?:png|json)$/i, "")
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
