import { AutoArrange } from "./AutoArrange.js";
import { SceneTools, createFrame } from "./Annotations.js";
import { Appearance } from "./Appearance.js";
import { useReducer } from "react";
import { Boxes, Copy, Maximize, Minus, Plus, Trash2 } from "lucide-react";
import {
  ArrangeTools,
  LayoutTools,
  type LayoutPreferences,
} from "./LayoutTools.js";
import { Canvas } from "./Canvas.js";
import { empty } from "../graph/document.js";
import type { Bindings } from "../settings/shortcuts.js";
import type { Queue } from "../execution/useQueue.js";
import type { Session } from "../graph/useProject.js";
import type { CanvasActions } from "./useCanvasActions.js";
export function CanvasWorkspace({
  s,
  q,
  actions,
  preferences,
  bindings,
  openLibrary,
  showInspector,
  epoch,
}: {
  s: Session;
  q: Queue;
  actions: CanvasActions;
  preferences: LayoutPreferences;
  bindings: Bindings;
  openLibrary: () => void;
  showInspector: (visible: boolean) => void;
  epoch: number;
}) {
  const {
    api,
    setApi,
    canvas,
    pointer,
    sceneId,
    screenCenter,
    menu,
    popup,
    openMenu,
    inspect,
    add,
    selectedNodes,
    onlyNodes,
    groupNodes,
    duplicateSelection,
    removeNodes,
  } = actions;
  const { layout } = preferences;
  const [, refreshView] = useReducer((revision: number) => revision + 1, 0);
  return (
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
        if (e.dataTransfer.types.includes("application/aldente"))
          e.preventDefault();
      }}
      onDrop={(e) => {
        const type = e.dataTransfer.getData("application/aldente");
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
        key={sceneId + ":" + epoch}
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
        <button className="empty" onClick={openLibrary}>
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
        <LayoutTools {...preferences} shortcuts={bindings} />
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
  );
}
