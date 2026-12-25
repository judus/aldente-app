import type { RefObject } from "react";
import { Bookmark, StickyNote, X } from "lucide-react";
import { workflowBytes, type Annotation } from "@maduser/aldente-app/graph";
import type { EditorAPI } from "@maduser/aldente-app/editor";
import type { Session } from "../graph/useProject.js";
import { Flyout } from "./LayoutTools.js";
export function createFrame(s: Session, api: EditorAPI | null) {
  const boxes = api?.bounds().filter((b) => s.ids.includes(b.id));
  if (!boxes?.length || boxes.length !== s.ids.length)
    return s.report("Wait for the selection to finish measuring.");
  const x = Math.min(...boxes.map((b) => b.x)) - 24,
    y = Math.min(...boxes.map((b) => b.y)) - 64;
  const width = Math.max(...boxes.map((b) => b.x + b.width)) + 24 - x,
    height = Math.max(...boxes.map((b) => b.y + b.height)) + 24 - y;
  s.edit((g) => {
    const id = crypto.randomUUID();
    for (const a of g.annotations ?? [])
      if (a.kind === "frame")
        a.members = a.members.filter((i) => !s.ids.includes(i));
    (g.annotations ??= []).push({
      id,
      kind: "frame",
      members: s.ids,
      text: "Frame",
      position: { x, y },
      size: { width, height },
      tint: "#35475b",
    });
    return [id];
  });
}
export function AnnotationInspector({
  s,
  item,
}: {
  s: Session;
  item: Annotation;
}) {
  function update(fn: (a: Annotation) => void, group = "") {
    s.edit(
      (g) => {
        const a = g.annotations?.find((a) => a.id === item.id);
        if (!a) throw Error("Annotation removed");
        fn(a);
      },
      group ? { group: item.id + ":" + group } : {},
    );
  }
  return (
    <div className="appearance annotation-fields">
      <small>
        Workflow limit · {workflowBytes / 1024} KiB including annotations
      </small>
      <label>
        {item.kind === "note" ? "Note text" : "Frame title"}
        {item.kind === "note" ? (
          <textarea
            rows={7}
            maxLength={4096}
            value={item.text}
            onChange={(e) => update((a) => (a.text = e.target.value), "text")}
          />
        ) : (
          <input
            key={item.text}
            maxLength={80}
            defaultValue={item.text}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            onBlur={(e) => {
              const el = e.target;
              const t = el.value.trim();
              if (t && t !== item.text) update((a) => (a.text = t));
              else el.value = item.text;
            }}
          />
        )}
      </label>
      <label>
        Tint
        <input
          type="color"
          value={item.tint}
          onChange={(e) => update((a) => (a.tint = e.target.value), "tint")}
        />
      </label>
      {item.kind === "frame" && (
        <>
          <small>Frame members</small>
          {s.graph.nodes.map((n) => (
            <label key={n.id}>
              <input
                type="checkbox"
                checked={item.members.includes(n.id)}
                disabled={s.graph.annotations?.some(
                  (a) =>
                    a !== item &&
                    a.kind === "frame" &&
                    a.members.includes(n.id),
                )}
                onChange={(e) =>
                  update((a) => {
                    if (a.kind === "frame")
                      a.members = e.target.checked
                        ? [...a.members, n.id]
                        : a.members.filter((i) => i !== n.id);
                  })
                }
              />
              {n.title ?? n.type} · {n.id.slice(0, 6)}
            </label>
          ))}
        </>
      )}
    </div>
  );
}
export function SceneTools({
  s,
  api,
  addNote,
}: {
  s: Session;
  api: RefObject<EditorAPI | null>;
  addNote: () => void;
}) {
  return (
    <>
      <button title="Add note" onClick={addNote}>
        <StickyNote />
      </button>
      <Flyout title="Camera bookmarks" icon={<Bookmark />}>
        {(close) => (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const n = String(
                  new FormData(e.currentTarget).get("name"),
                ).trim();
                if (n && api.current) {
                  s.bookmark(n, api.current.viewport());
                  e.currentTarget.reset();
                }
              }}
            >
              <input
                aria-label="Bookmark name"
                name="name"
                maxLength={48}
                placeholder="Name this view"
                required
              />
              <button>Save view in tab</button>
            </form>
            {[...s.bookmarks].map(([n, v]) => (
              <div key={n} className="bookmark">
                <button
                  onClick={() => {
                    api.current?.restore(v);
                    close();
                  }}
                >
                  {n}
                </button>
                <button title={"Remove " + n} onClick={() => s.bookmark(n)}>
                  <X />
                </button>
              </div>
            ))}
          </>
        )}
      </Flyout>
    </>
  );
}
