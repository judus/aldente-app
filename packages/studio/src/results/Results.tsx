import type { Project, Values } from "@maduser/aldente-app/graph";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Download,
  FileImage,
  FileText,
  RefreshCw,
  TriangleAlert,
  Workflow,
} from "lucide-react";
import { server } from "../host/host.js";
import type { SavedResult } from "../host/apiSchemas.js";
import type { Manager } from "../workflows/useWorkflows.js";
import { message } from "../shared/message.js";
import { readWorkflow } from "./recovery.js";
import "./results.css";

export const saveExtensions: Readonly<Record<string, string>> = {
  save_text_v1: "txt",
  save_png_v1: "png",
  save_pdf_v1: "pdf",
};

function name(file: SavedResult) {
  return file.path.split("/").at(-1) ?? file.path;
}
function link(file: SavedResult, sidecar = false) {
  if (!server) throw Error("Storage requires Studio");
  return (
    server.base + "/results/" + file.id + "/" + (sidecar ? "workflow" : "file")
  );
}

export function SavedFile({ file }: { file: SavedResult }) {
  return (
    <div className="saved-file nodrag">
      {file.bytes === null ? (
        <span>File missing</span>
      ) : (
        <>
          <Check />
          <span>Saved</span>
        </>
      )}
      {file.bytes === null ? (
        <small>{name(file)}</small>
      ) : (
        <a href={link(file)} download title={file.path}>
          <Download />
          {name(file)}
        </a>
      )}
    </div>
  );
}
export function Results({ w, opened }: { w: Manager; opened: () => void }) {
  const [files, set] = useState<SavedResult[]>([]);
  const [next, cursor] = useState<number | null>(null);
  const [busy, wait] = useState(true);
  const [issue, error] = useState("");
  const [page, load] = useState<{ before?: number }>({});
  useEffect(() => {
    if (!server) return;
    let disposed = false;
    wait(true);
    error("");
    server
      .results(page.before)
      .then((result) => {
        if (disposed) return;
        set((list) =>
          page.before ? [...list, ...result.items] : result.items,
        );
        cursor(result.next);
      })
      .catch((e) => {
        if (!disposed) error(message(e));
      })
      .finally(() => {
        if (!disposed) wait(false);
      });
    return () => {
      disposed = true;
    };
  }, [page]);
  async function recover(file: SavedResult) {
    try {
      const response = await fetch(link(file, file.sidecar), {
        mode: "same-origin",
        redirect: "error",
      });
      if (!response.ok) throw Error("File unavailable. Refresh the library.");
      const { data, inputs } = await readWorkflow(
        await response.blob(),
        !file.sidecar,
      );
      w.importFile(file.workflow, data, inputs);
      opened();
    } catch (e) {
      error(message(e));
    }
  }
  return (
    <div className="result-files">
      <div>
        <small>Private files</small>
        <button
          aria-label="Refresh files"
          disabled={busy}
          onClick={() => load({})}
        >
          <RefreshCw />
        </button>
      </div>
      {issue && <p role="alert">{issue}</p>}
      {!files.length && !busy && !issue && (
        <p>
          Connect a save node to keep files here, including intermediate
          results.
        </p>
      )}
      {files.map((f) => (
        <article key={f.id}>
          <div>
            {f.path.endsWith(".png") ? <FileImage /> : <FileText />}
            <strong>{name(f)}</strong>
          </div>
          <small>
            {f.workflow} · {new Date(f.created).toLocaleString()}
          </small>
          <code>{f.path.replace(/^aldente\/results\/[a-f0-9]{64}\//, "")}</code>
          <small>
            {f.bytes === null
              ? "File missing"
              : f.bytes.toLocaleString() + " bytes"}{" "}
            ·{" "}
            {f.recovery === "off"
              ? "No workflow"
              : f.recovery === "embedded"
                ? "Workflow embedded"
                : f.sidecar
                  ? "Workflow sidecar"
                  : "Sidecar missing"}
          </small>
          <div>
            {f.bytes !== null && (
              <a href={link(f)} download title={f.path}>
                <Download />
                Download
              </a>
            )}
            {f.sidecar && (
              <a href={link(f, true)} download>
                <Workflow />
                Workflow JSON
              </a>
            )}
          </div>
          {(f.sidecar || (f.recovery === "embedded" && f.bytes !== null)) && (
            <button onClick={() => void recover(f)}>
              <ArrowUpRight />
              Open workflow
            </button>
          )}
        </article>
      ))}
      {busy ? (
        <p>Loading files…</p>
      ) : (
        next !== null && (
          <button onClick={() => load({ before: next })}>More files</button>
        )
      )}
    </div>
  );
}

const empty: Values = {};
export function TargetWarning({
  doc,
  inputs = empty,
  revision,
  footer = false,
  fitKeys,
}: {
  doc: Project;
  inputs?: Values;
  revision?: string;
  footer?: boolean;
  fitKeys?: string;
}) {
  const [warning, warn] = useState("");
  useEffect(() => {
    const api = server;
    const hasSave = [doc.root, ...doc.definitions.map((d) => d.graph)].some(
      (g) => g.nodes.some((n) => Object.hasOwn(saveExtensions, n.type)),
    );
    if (!api || !hasSave) {
      warn("");
      return;
    }
    let stale = false;
    async function check() {
      if (!api) return;
      try {
        const targets = await api.targets(doc, inputs);
        if (stale) return;
        const names = targets.map((t) => t.name);
        const duplicate = names.find((name, i) => names.indexOf(name) !== i);
        const existing = targets.filter((t) => t.exists);
        const repeated = targets.filter((t) => t.fixed);
        const priority = existing.length ? existing : repeated;
        const label = priority.map((t) => t.name).join(", ");
        warn(
          duplicate
            ? "Multiple nodes write " + duplicate + " — the last write wins."
            : existing.length
              ? "Will overwrite " + label
              : repeated.length
                ? "Fixed filename — repeated runs overwrite " + label
                : targets.length
                  ? "Runs resolving to the same filename overwrite " +
                    names.join(", ")
                  : "",
        );
      } catch (e) {
        if (!stale) warn("Filename check: " + message(e));
      }
    }
    const start = window.setTimeout(() => void check(), 240);
    const timer = window.setInterval(() => void check(), 60000);
    return () => {
      stale = true;
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, [doc, inputs, revision]);
  if (warning)
    return (
      <span className="target-warning" role="status" title={warning}>
        <TriangleAlert />
        {warning}
      </span>
    );
  return footer ? (
    <span>
      Drag to pan　 ·　 Shift-drag to select　 ·　{" "}
      {fitKeys && fitKeys + " to fit　 ·　 "}Right-click an input to unplug
    </span>
  ) : null;
}
