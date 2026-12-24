import { type Bindings, hint } from "../settings/shortcuts.js";
import { server } from "../host/host.js";
import { useEffect, useRef, useState } from "react";
import {
  FilePlus,
  FolderOpen,
  Download,
  RotateCcw,
  Save,
  SaveAll,
  Star,
  Search,
  Trash2,
  Pencil,
  X,
  Plus,
  Workflow as Diagram,
  Clock3,
} from "lucide-react";
import { message } from "../shared/message.js";
import { dirty, fileById, suggest, type Workflow } from "./workflows.js";
import type { Manager } from "./useWorkflows.js";
import { Modal } from "../shared/Modal.js";

export function Tabs({ w }: { w: Manager }) {
  const selected = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    document.title = w.active.name + " · AlDente Studio";
    selected.current?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [w.active.id, w.active.name]);
  return (
    <div className="tabline">
      <div
        className="tabs"
        role="tablist"
        aria-label="Open workflows"
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX))
            e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {w.space.open.map((id, i) => {
          const file = fileById(w.space, id);
          const active = file.id === w.active.id;
          return (
            <div key={id} className={"tab" + (active ? " active" : "")}>
              <button
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                ref={active ? selected : null}
                title={file.name + (dirty(file) ? " · Unsaved changes" : "")}
                onClick={() => w.open(id)}
                onDoubleClick={() => w.request("Rename", file)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                    e.stopPropagation();
                    e.preventDefault();
                    const ids = w.space.open;
                    const next =
                      ids[
                        (i + (e.key === "ArrowRight" ? 1 : -1) + ids.length) %
                          ids.length
                      ];
                    if (next) {
                      w.open(next);
                      requestAnimationFrame(() => selected.current?.focus());
                    }
                  }
                }}
              >
                <Diagram />
                <span>{file.name}</span>
                {dirty(file) && (
                  <i className="draft" aria-label="Unsaved changes" />
                )}
              </button>
              <button
                className="tab-close"
                aria-label={"Close " + file.name}
                onClick={() => w.request("Close", file)}
              >
                <X />
              </button>
            </div>
          );
        })}
      </div>
      <button aria-label="New workflow" title="New workflow" onClick={w.add}>
        <Plus />
      </button>
    </div>
  );
}

export function WorkflowActions({
  w,
  shortcuts,
}: {
  w: Manager;
  shortcuts: Bindings;
}) {
  return (
    <div className="save-actions">
      <button
        title={hint(shortcuts, "save", "Save")}
        aria-label="Save"
        onClick={() => w.request("Save")}
      >
        <Save />
      </button>
      <button
        title={hint(shortcuts, "saveAs", "Save As")}
        aria-label="Save As"
        onClick={() => w.request("Save As")}
      >
        <SaveAll />
      </button>
    </div>
  );
}

export function WorkflowBrowser({
  w,
  upload,
  download,
  reset,
}: {
  w: Manager;
  upload: () => void;
  download: () => void;
  reset: () => void;
}) {
  const [query, filter] = useState("");
  const [recent, sort] = useState(true);
  const list = w.space.files
    .filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort(
      (a, b) =>
        Number(b.favorite) - Number(a.favorite) ||
        (recent ? b.modified - a.modified : a.name.localeCompare(b.name)),
    );
  return (
    <section className="browser">
      <div className="file-actions">
        <button onClick={w.add}>
          <FilePlus />
          New workflow
        </button>
        <button onClick={upload}>
          <FolderOpen />
          {server ? "Import JSON or PNG" : "Import JSON"}
        </button>
        <button onClick={() => w.request("Save")}>
          <Save />
          Save
        </button>
        <button onClick={() => w.request("Save As")}>
          <SaveAll />
          Save As
        </button>
      </div>
      <label className="search">
        <Search size={16} />
        <input
          aria-label="Search workflows"
          placeholder="Search workflows…"
          value={query}
          onChange={(e) => filter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && list[0]) w.open(list[0].id);
          }}
        />
      </label>
      <div className="list-heading">
        <h4>{server ? "On server" : "In this browser"}</h4>
        <button title="Change sort order" onClick={() => sort(!recent)}>
          <Clock3 />
          {recent ? "Recent" : "A–Z"}
        </button>
      </div>
      {!list.length && <p>No matching workflows.</p>}
      <ul>
        {list.map((file) => (
          <li key={file.id} className={file === w.active ? "current" : ""}>
            <button
              className="favorite"
              aria-label={"Favorite " + file.name}
              aria-pressed={file.favorite}
              onClick={() => w.favorite(file)}
            >
              <Star />
            </button>
            <button
              className="open-file"
              title={file.name}
              onClick={() => w.open(file.id)}
              aria-label={"Open " + file.name}
            >
              <span>{file.name}</span>
              <small>
                {dirty(file) ? "Draft · " : ""}
                {file.doc.root.nodes.length} nodes ·{" "}
                {file.doc.root.cables.length} cables
              </small>
            </button>
            <button
              aria-label={"Rename " + file.name}
              onClick={() => w.request("Rename", file)}
            >
              <Pencil />
            </button>
            <button
              aria-label={"Delete " + file.name}
              onClick={() => w.request("Delete", file)}
            >
              <Trash2 />
            </button>
          </li>
        ))}
      </ul>
      <section className="files">
        <h4>Current workflow</h4>
        <button onClick={download}>
          <Download />
          Export JSON
        </button>
        <button onClick={reset}>
          <RotateCcw />
          {server ? "Clear workflow" : "Reset scene"}
        </button>
      </section>
    </section>
  );
}
export function WorkflowPrompt({
  w,
  operation,
  file,
}: {
  w: Manager;
  operation: NonNullable<Manager["prompt"]>["operation"];
  file: Workflow;
}) {
  const [error, report] = useState("");
  const isDelete = operation === "Delete",
    isClose = operation === "Close";
  const needsName = !isDelete && (!isClose || !file.saved);
  const name =
    operation === "Save As"
      ? suggest(w.space.files, file.name.slice(0, 72) + " copy")
      : file.name;
  const title = isClose
    ? "Save changes?"
    : isDelete
      ? "Delete workflow?"
      : operation === "Save As"
        ? "Save As"
        : operation + " workflow";
  function submit(name: string, discard = false) {
    try {
      w.submit(name, discard);
    } catch (e) {
      report(message(e));
    }
  }
  return (
    <Modal title={title} close={w.dismiss}>
      <form
        className="workflow-prompt"
        onSubmit={(e) => {
          e.preventDefault();
          submit(
            needsName
              ? String(new FormData(e.currentTarget).get("name"))
              : name,
          );
        }}
      >
        {isDelete && (
          <p>
            Delete <strong>{file.name}</strong> and its draft from{" "}
            {server ? "the server" : "this browser"}? This cannot be undone.
          </p>
        )}
        {isClose && (
          <p>
            Save your changes to <strong>{file.name}</strong> before closing?
          </p>
        )}
        {operation === "Save As" && (
          <p>The copy opens in a new tab. Your original stays open.</p>
        )}
        {needsName && (
          <label>
            Workflow name
            <input
              name="name"
              required
              maxLength={80}
              defaultValue={name}
              onFocus={(e) => e.currentTarget.select()}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div>
          <button type="button" onClick={w.dismiss}>
            Cancel
          </button>
          {isClose && (
            <button
              type="button"
              className="danger"
              onClick={() => submit(name, true)}
            >
              Discard
            </button>
          )}
          <button className={isDelete ? "danger" : "run"}>
            {isClose
              ? "Save"
              : operation === "Save As"
                ? "Save copy"
                : operation}
          </button>
        </div>
      </form>
    </Modal>
  );
}
