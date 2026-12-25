import { install, ref } from "../compositions/compositionLibrary.js";
import { message } from "../shared/message.js";
import { useRef, useState } from "react";
import {
  snapPoint,
  type CableDrop,
  type EditorAPI,
  type LayoutOptions,
  type Point,
} from "@maduser/aldente-app/editor";
import { cardWidth } from "./Canvas.js";
import {
  copySelection,
  duplicate,
  pasteSelection,
  placement,
  type SelectionClip,
} from "../graph/selection.js";
import { connect, items, remove } from "../graph/document.js";
import { loopMembers } from "../graph/loops.js";
import { block } from "../graph/blocks.js";
import type { Session } from "../graph/useProject.js";
type ClipboardAction = "cut" | "copy";
type Menu = {
  screen: Point;
  at: Point;
  ids: string[];
  target?: string;
  drop?: CableDrop;
  centered?: boolean;
};
export function useCanvasActions(
  s: Session,
  workflowId: string,
  layout: LayoutOptions,
  showInspector: (visible: boolean) => void,
) {
  const [menu, popup] = useState<Menu>();
  const [source, editSource] = useState<string | File>();
  function openSource(name: string | File) {
    popup(undefined);
    editSource(name);
  }
  const [publishing, publish] = useState<string>();
  const [group, composeIds] = useState<string[]>();
  const api = useRef<EditorAPI | null>(null);

  const [clip, setClip] = useState<
    SelectionClip & { action: ClipboardAction }
  >();
  const pointer = useRef<Point | null>(null);
  const sceneId = workflowId + ":" + s.key;
  const canvas = useRef<HTMLDivElement>(null);
  const setApi = useRef((v: EditorAPI) => {
    api.current = v;
  });
  const active = menu?.ids ?? s.ids;
  const selectedNodes = s.graph.nodes.filter((n) => active.includes(n.id));
  const onlyNodes = selectedNodes.length === active.length;
  function startPublish(type: string) {
    popup(undefined);
    s.report("");
    publish(type);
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

  return {
    api,
    setApi,
    canvas,
    pointer,
    sceneId,
    screenCenter,
    menu,
    popup,
    openMenu,
    searchNodes,
    inspect,
    add,
    source,
    editSource,
    openSource,
    publishing,
    publish,
    startPublish,
    group,
    composeIds,
    groupNodes,
    collapseLoop,
    active,
    selectedNodes,
    onlyNodes,
    clip,
    capture,
    paste,
    duplicateSelection,
    removeNodes,
    shortcuts: {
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
  };
}
export type CanvasActions = ReturnType<typeof useCanvasActions>;
