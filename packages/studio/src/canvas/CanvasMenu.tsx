import { hint, type Bindings } from "../settings/shortcuts.js";
import { availableUpdate } from "../compositions/compositionLibrary.js";
import {
  FileCode2,
  Plug,
  Pause,
  Upload,
  Unlink,
  ArrowUpCircle,
  Boxes,
  Copy,
  Scissors,
  ClipboardCopy,
  ClipboardPaste,
  SlidersHorizontal,
  Trash2,
  UnfoldVertical,
} from "lucide-react";
import { editor, sourceName, server, catalog } from "../host/host.js";
import { definition, find } from "@maduser/aldente-app/graph";
import { NodePicker } from "../nodes/NodePicker.js";
import { unpack } from "../graph/document.js";
import { loopType, isLoop } from "../graph/loops.js";
import type { Queue } from "../execution/useQueue.js";
import type { Session } from "../graph/useProject.js";
import type { CanvasActions } from "./useCanvasActions.js";
export function CanvasMenu({
  s,
  q,
  actions,
  bindings,
}: {
  s: Session;
  q: Queue;
  actions: CanvasActions;
  bindings: Bindings;
}) {
  const {
    menu,
    popup,
    active,
    selectedNodes,
    inspect,
    collapseLoop,
    openSource,
    startPublish,
    groupNodes,
    capture,
    duplicateSelection,
    removeNodes,
    clip,
    paste,
    add,
  } = actions;
  if (!menu || menu.centered) return null;
  const single =
    active.length === 1 && active[0] ? selectedNodes[0] : undefined;
  const target =
    menu?.target && s.graph.nodes.find((n) => n.id === menu.target);
  const editable = single && sourceName(single.type);
  const instance =
    single && s.doc.definitions.some((d) => d.id === single.type)
      ? single
      : undefined;
  const link = instance
    ? definition(s.doc, instance.type).publication
    : undefined;
  const upgrade = instance && availableUpdate(s.library, instance.type, link);
  return (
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
          {single && catalog[single.type]?.error && !instance && (
            <button
              onClick={() => {
                s.edit((g) => {
                  const node = find(g, single.id);
                  if (node.onError) {
                    if (
                      g.cables.some(
                        (c) =>
                          c.from.node === node.id && c.from.port === "onError",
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
              Edit {editor.language} source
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
            title={hint(bindings, "cut", "Cut selection")}
          >
            <Scissors /> Cut
          </button>
          <button
            onClick={() => capture("copy")}
            title={hint(bindings, "copy", "Copy selection")}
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
              title={hint(bindings, "paste", "Paste selection")}
            >
              <ClipboardPaste /> Paste here
            </button>
          )}
          <NodePicker s={s} add={add} drop={menu.drop} />
        </>
      )}
    </div>
  );
}
