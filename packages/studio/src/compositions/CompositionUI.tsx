import { server } from "../host/host.js";
import { useState } from "react";
import { Boxes, Link2, Unlink, Plus, Search, Upload } from "lucide-react";
import {
  definition,
  type Definition,
  type Block,
} from "@maduser/aldente-app/graph";
import {
  latest,
  versions,
  linkedVersions,
  ref,
  type Release,
} from "./compositionLibrary.js";
import { Modal } from "../shared/Modal.js";
import type { Manager } from "../workflows/useWorkflows.js";
import type { Session } from "../graph/useProject.js";
import { message } from "../shared/message.js";

export function PublishDialog({
  w,
  type,
  close,
  published,
}: {
  w: Manager;
  type: string;
  close: () => void;
  published: () => void;
}) {
  const local = definition(w.active.doc, type);
  const heads = latest(w.space.releases);
  const source = heads
    .filter((r) => r.source.file === w.active.id && r.source.type === type)
    .sort((a, b) => b.published - a.published)[0];
  const [family, target] = useState(source?.family ?? "");
  const head = heads.find((r) => r.family === family);
  const [error, report] = useState("");
  const version = (head?.version ?? 0) + 1;
  return (
    <Modal title="Save to composition library" close={close}>
      <form
        className="workflow-prompt publish"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          try {
            w.publish(type, {
              family,
              name: String(form.get("name")),
              category: String(form.get("category")),
              description: String(form.get("description")),
            });
            published();
          } catch (e) {
            report(message(e));
          }
        }}
      >
        <label>
          Publish as
          <select
            value={family}
            onChange={(e) => {
              target(e.target.value);
              report("");
            }}
          >
            <option value="">New composition</option>
            {heads.map((r) => (
              <option key={r.family} value={r.family}>
                {r.name} · v{r.version + 1}
              </option>
            ))}
          </select>
        </label>
        <section key={family}>
          <label>
            Name
            <input
              name="name"
              required
              maxLength={48}
              readOnly={!!head}
              defaultValue={head?.name ?? local.name}
            />
          </label>
          <label>
            Category
            <input
              name="category"
              required
              maxLength={48}
              defaultValue={head?.category ?? "General"}
            />
          </label>
          <label>
            Description
            <textarea
              name="description"
              rows={3}
              maxLength={500}
              placeholder="What does this composition do?"
              defaultValue={head?.description ?? ""}
            />
          </label>
        </section>
        <p>
          Publish the definition of <strong>{local.name}</strong> with its
          defaults and nested graphs. This workflow stays editable. Existing
          links keep their versions.
        </p>
        {error && <p role="alert">{error}</p>}
        <div>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="run">
            <Upload />
            Publish v{version}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function VersionSelect({
  history,
  entry,
  change,
}: {
  history: Release[];
  entry: string;
  change: (id: string) => void;
}) {
  return (
    <select
      aria-label="Composition version"
      value={entry}
      onChange={(e) => change(e.target.value)}
    >
      {history.map((r, i) => (
        <option key={r.entry} value={r.entry}>
          v{r.version}
          {i === 0 ? " · latest" : ""}
        </option>
      ))}
    </select>
  );
}
function ReleaseCard({
  history,
  add,
}: {
  history: Release[];
  add: (type: string) => void;
}) {
  const [chosen, choose] = useState<string>();
  const r = history.find((x) => x.entry === chosen) ?? history[0];
  if (!r) return null;
  const d = definition(r.bundle, r.entry);
  return (
    <article className="release">
      <strong>
        <Link2 size={15} /> {r.name}
      </strong>
      <small>
        {r.category} · {d.inputs.length} in · {d.outputs.length} out ·{" "}
        {d.parameters.length} controls
      </small>
      {r.description && <p>{r.description}</p>}
      <div>
        <VersionSelect history={history} entry={r.entry} change={choose} />
        <button
          draggable
          onDragStart={(e) =>
            e.dataTransfer.setData("application/aldente", ref(r))
          }
          onClick={() => add(ref(r))}
        >
          <Plus />
          Add linked
        </button>
      </div>
    </article>
  );
}
export function CompositionLibrary({
  s,
  publish,
  add,
}: {
  s: Session;
  publish: (type: string) => void;
  add: (type: string) => void;
}) {
  const [query, search] = useState("");
  const matches = (text: string) =>
    text.toLowerCase().includes(query.trim().toLowerCase());
  const heads = latest(s.library).filter((r) =>
    matches([r.name, r.category, r.description].join(" ")),
  );
  const local = s.doc.definitions.filter(
    (d) => !s.locked.has(d.id) && matches(d.name),
  );
  return (
    <section className="shelf">
      <label className="search">
        <Search size={16} />
        <input
          aria-label="Search compositions"
          placeholder="Search name, category…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <h4>In this workflow</h4>
      {!local.length && (
        <p>
          {query
            ? "No matching local compositions."
            : "Select nodes and choose Compose to create a local definition."}
        </p>
      )}
      {local.map((d) => (
        <div className="local-row" key={d.id}>
          <button title="Edit local definition" onClick={() => s.go([d.id])}>
            <Boxes />
            {d.name}
          </button>
          <button
            title="Save to composition library"
            onClick={() => publish(d.id)}
          >
            <Upload />
            Publish
          </button>
        </div>
      ))}
      <h4>{server ? "Shared on server" : "Shared in this browser"}</h4>
      {!heads.length && (
        <p>
          {query
            ? "No matching publications."
            : "Publish a local composition to reuse it across workflows."}
        </p>
      )}
      {heads.map((r) => (
        <ReleaseCard
          key={r.entry}
          history={versions(s.library, r.family)}
          add={add}
        />
      ))}
    </section>
  );
}

export function VersionInspector({
  s,
  node,
  d,
}: {
  s: Session;
  node: Block;
  d: Definition;
}) {
  const [selected, choose] = useState<string>();
  const link = d.publication;
  if (!link) return null;
  const history = linkedVersions(s.library, node.type, link);
  const target = history.find((r) => r.entry === selected) ?? history[0];
  return (
    <section className="release">
      <strong>
        <Link2 size={15} />
        Linked · v{link.version}
      </strong>
      {target ? (
        <>
          <p>{target.description || target.category}</p>
          <div>
            <VersionSelect
              history={history}
              entry={target.entry}
              change={choose}
            />
            <button
              disabled={target.entry === node.type}
              onClick={() => s.updateVersion(node.id, target)}
            >
              {target.entry === node.type
                ? "Current"
                : target.version > link.version
                  ? "Update to v" + target.version
                  : "Use v" + target.version}
            </button>
          </div>
        </>
      ) : (
        <p>
          This version is bundled with the workflow and isn't in this
          workspace’s library.
        </p>
      )}
      <button onClick={() => s.makeLocal(node.id)}>
        <Unlink />
        Make local
      </button>
    </section>
  );
}
