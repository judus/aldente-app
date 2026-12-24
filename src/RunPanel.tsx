import { Pause, Play, StepForward, Square, ChevronDown } from "lucide-react";
import { active, type Queue } from "./useQueue.js";
import { SavedFile } from "./Results.js";
import { Output } from "./Panels.js";
import type { Manager } from "./useWorkflows.js";
import type { Session } from "./useProject.js";
import { describe } from "./host.js";
import "./execution.css";

export function RunBar({ q, w }: { q: Queue; w: Manager }) {
  const api = w.active.doc.interface;
  const action =
    api?.inputs.length || api?.parameters.length
      ? () => q.options(true)
      : () => void q.submit();
  return (
    <>
      <select
        className="exception-mode"
        title="Break on exception for new runs"
        aria-label="Break on exception"
        value={q.exceptions}
        onChange={(e) => q.breakOn(e.target.value)}
      >
        <option value="never">Exceptions · Never</option>
        <option value="unhandled">Break · Unhandled</option>
        <option value="all">Break · All</option>
      </select>
      <div className="queue-buttons">
        <button className="run" onClick={action}>
          <Play fill="currentColor" />
          Queue
        </button>
        <button
          className="run"
          title="Queue options"
          aria-label="Queue options"
          onClick={() => q.options(true)}
        >
          <ChevronDown />
        </button>
      </div>
      <button
        title="Cancel selected run"
        aria-label="Cancel run"
        disabled={!q.live}
        onClick={() => void q.command("cancel")}
      >
        <Square />
      </button>
    </>
  );
}
export function DebugButton({
  q,
  id,
  title,
}: {
  q: Queue;
  id: string;
  title: string;
}) {
  const armed = Object.hasOwn(q.points, id) ? q.points[id] : undefined;
  const here = q.here;
  const current = here?.node === id || here?.node?.startsWith(id + "/");
  const position = Object.entries(here?.inspection?.iteration ?? {}).find(
    ([send]) => send === id || send.startsWith(id + "/"),
  )?.[1];
  const paused = current && here?.status === "paused";
  const hint = paused
    ? "Continue"
    : armed
      ? "Remove breakpoint"
      : "Pause after";
  return (
    <button
      title={hint + " · " + title}
      aria-label={hint + " " + title}
      aria-pressed={!!armed}
      data-outcome={here?.trace[id]}
      data-live={current ? here?.status : undefined}
      className="breakpoint"
      onClick={() =>
        paused ? void q.command("resume") : q.toggle(id, armed ?? "after")
      }
    >
      {position && <span>{position}</span>}
      {here?.trace[id] && !paused && <span>{here.trace[id]}</span>}
      {paused ? <Play /> : <Pause />}
    </button>
  );
}

function label(s: Session, path: string | null) {
  if (!path) return "";
  let graph = s.doc.root;
  const names = [];
  for (const id of path.split("/")) {
    const node = graph.nodes.find((n) => n.id === id);
    if (!node) return path;
    names.push(describe(s.doc).spec(node.type).title);
    const def = s.doc.definitions.find((d) => d.id === node.type);
    if (def) graph = def.graph;
  }
  return names.join(" / ");
}
export function RunPanel({ q, w, s }: { q: Queue; w: Manager; s: Session }) {
  const run = q.run;
  const jobs = q.rows.filter(active);
  const history = q.rows.filter((r) => !active(r));
  return (
    <div className="execution">
      {q.issue && <p role="alert">{q.issue}</p>}
      {run && (
        <section className="monitor" data-state={run.status}>
          <small>
            {run.status.replaceAll("_", " ")} · {run.done}/{run.total}
          </small>
          <strong>{run.name}</strong>
          <progress value={run.done} max={run.total} />
          {run.node && (
            <p>
              {run.phase} · {q.here ? label(s, run.node) : run.node}
            </p>
          )}
          {Object.entries(run.trace).map(([id, state]) => (
            <div className="outcome" data-outcome={state} key={id}>
              {q.here ? label(s, id) : id} · {state}
            </div>
          ))}
          {run.error && <p role="alert">{run.error}</p>}
          {run.status === "paused" &&
            run.phase === "after" &&
            run.pdfPreviews.some((p) => p.node === run.node) && (
              <p>
                Review the PDF on the canvas. Continue to run downstream nodes
                or cancel to stop here.
              </p>
            )}
          <div className="commands">
            {run.status === "paused" && (
              <>
                <button
                  className="run"
                  onClick={() => void q.command("resume")}
                >
                  <Play />
                  Continue
                </button>
                <button onClick={() => void q.command("step")}>
                  <StepForward />
                  Step
                </button>
              </>
            )}
            {run.status === "running" && (
              <button onClick={() => void q.command("pause")}>
                <Pause />
                Pause
              </button>
            )}
            {active(run) && (
              <button onClick={() => void q.command("cancel")}>
                <Square />
                Cancel
              </button>
            )}
          </div>
          {Object.entries(run.inspection ?? {}).map(([group, values]) =>
            Object.keys(values).length > 0 ? (
              <div key={group}>
                <h4>{group}</h4>
                {Object.entries(values).map(([field, value]) => (
                  <div key={field}>
                    <small>
                      {group === "iteration" && q.here
                        ? label(s, field)
                        : field}
                      {group !== "iteration" && " · " + typeof value}
                    </small>
                    <pre>{String(value)}</pre>
                  </div>
                ))}
              </div>
            ) : null,
          )}
          {run.files.map((file) => (
            <SavedFile key={file.id} file={file} />
          ))}
          {run.outputs
            .filter((o) => !o.preview)
            .map((o, i) => (
              <Output key={o.id} item={o} index={i + 1} />
            ))}
          {(run.status === "completed" ||
            run.status === "completed_with_errors") &&
            !run.outputs.length &&
            !run.pdfPreviews.length &&
            !run.files.length && <p>No published outputs.</p>}
        </section>
      )}
      {!q.rows.length && <p>Queue a workflow to see its progress here.</p>}
      {(
        [
          ["Active", jobs],
          ["History", history],
        ] as const
      ).map(([title, list]) =>
        list.length ? (
          <section key={title}>
            <h4>
              {title} · {list.length}
            </h4>
            {list.map((item) => (
              <button
                className="job"
                key={item.id}
                aria-pressed={item.id === q.selected}
                onClick={() => {
                  if (w.space.files.some((f) => f.id === item.workflow))
                    w.open(item.workflow);
                  q.focus(item.id);
                }}
              >
                <span>
                  {item.name}
                  <small>
                    {new Date(item.created).toLocaleTimeString()} ·{" "}
                    {item.id.slice(0, 6)}
                  </small>
                </span>
                <small data-state={item.status}>
                  {item.status.replaceAll("_", " ")}
                </small>
              </button>
            ))}
          </section>
        ) : null,
      )}
    </div>
  );
}
