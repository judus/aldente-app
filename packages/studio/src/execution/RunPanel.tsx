import {
  Activity,
  Pause,
  Play,
  StepForward,
  Square,
  ChevronDown,
} from "lucide-react";
import { active, type Queue } from "./useQueue.js";
import { SavedFile } from "../results/Results.js";
import { Output } from "../results/Output.js";
import type { Manager } from "../workflows/useWorkflows.js";
import type { Session } from "../graph/useProject.js";
import { PdfReviewButton } from "../results/PdfPreview.js";
import { describe, server } from "../host/host.js";
import "./execution.css";

export function RunBar({
  q,
  w,
  blocked,
}: {
  q: Queue;
  w: Manager;
  blocked: string;
}) {
  const api = w.active.doc.interface;
  const action =
    api?.inputs.length || api?.parameters.length
      ? () => q.options(true)
      : () => void q.submit();
  return (
    <>
      <button
        aria-label="Trace execution"
        title="Trace new runs · Cache previews, prompts and replies for 15 minutes"
        aria-pressed={q.capture}
        onClick={() => q.record(!q.capture)}
      >
        <Activity />
      </button>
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
        <button
          className="run"
          onClick={action}
          disabled={!!blocked}
          title={blocked}
        >
          <Play fill="currentColor" />
          Queue
        </button>
        <button
          className="run"
          title={blocked || "Queue options"}
          disabled={!!blocked}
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
  const here = q.matches ? q.here : undefined;
  const outcome = here?.capture ? undefined : here?.trace[id];
  const observed = q.observations.get(id);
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
      data-inspected={observed?.state}
      data-outcome={observed?.state ?? outcome}
      data-live={current ? here?.status : undefined}
      className="breakpoint"
      onClick={() =>
        paused ? void q.command("resume") : q.toggle(id, armed ?? "after")
      }
    >
      {position && <span>{position}</span>}
      {observed ? (
        <span>
          {observed.ms === null ? observed.state : observed.ms + " ms"}
        </span>
      ) : (
        outcome && !paused && <span>{outcome}</span>
      )}
      {paused ? <Play /> : <Pause />}
    </button>
  );
}

function label(
  s: Session,
  path: string | null,
  spec: ReturnType<typeof describe>["spec"],
) {
  if (!path) return "";
  let graph = s.doc.root;
  const names = [];
  for (const id of path.split("/")) {
    const node = graph.nodes.find((n) => n.id === id);
    if (!node) return path;
    names.push(node.title ?? spec(node.type).title);
    const def = s.doc.definitions.find((d) => d.id === node.type);
    if (def) graph = def.graph;
  }
  return names.join(" / ");
}
export function RunPanel({ q, w, s }: { q: Queue; w: Manager; s: Session }) {
  const run = q.run;
  const review =
    run?.status === "paused" && run.phase === "after"
      ? run.pdfPreviews.findLast((preview) => preview.node === run.node)
      : undefined;
  const { spec } = describe(s.doc);
  const display = (id: string) => (q.matches ? label(s, id, spec) : id);
  const outcomes = run?.capture
    ? [...q.trace.nodes.values()]
        .filter((e) => e.state !== "executed")
        .map((e) => [e.node, e.state] as const)
    : Object.entries(run?.trace ?? {});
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
          {!q.matches && (
            <small>
              {!q.here
                ? "This run belongs to another workflow."
                : q.hasSnapshot
                  ? "The workflow changed after this run was queued."
                  : "This session has no snapshot for this run."}
              {run.capture && " Canvas trace hidden."}
            </small>
          )}
          {q.requested && !run.capture && !active(run) && (
            <small>Trace expired or unavailable.</small>
          )}
          {run.capture && (
            <div className="trace-view">
              {run.capture.limited && (
                <small>
                  Trace limit reached. Later events are unavailable.
                </small>
              )}
              {!!q.trace.paths.size && (
                <label>
                  Iteration
                  <select
                    aria-label="Inspect iteration"
                    value={q.trace.key}
                    onChange={(e) => q.choose(e.target.value)}
                  >
                    {[...q.trace.paths].map(([key, path]) => (
                      <option key={key} value={key}>
                        {path
                          .map(
                            (i) =>
                              display(i.loop) +
                              " · " +
                              (i.index + 1) +
                              " / " +
                              i.count,
                          )
                          .join(" → ")}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <details>
                <summary>
                  Execution trace · {run.capture.entries.length}
                </summary>
                {[...q.trace.nodes.values()].map((entry) => (
                  <details key={entry.node}>
                    <summary>
                      {display(entry.node)} · {entry.state}{" "}
                      {entry.ms !== null && entry.ms + " ms"}
                    </summary>
                    <pre>
                      {JSON.stringify(
                        { inputs: entry.inputs, outputs: entry.outputs },
                        null,
                        2,
                      )}
                    </pre>
                  </details>
                ))}
              </details>
            </div>
          )}
          <progress value={run.done} max={run.total} />
          {run.node && (
            <p>
              {run.phase} · {display(run.node)}
            </p>
          )}
          {outcomes.map(([id, state]) => (
            <div className="outcome" data-outcome={state} key={id}>
              {display(id)} · {state}
            </div>
          ))}
          {run.error && <p role="alert">{run.error}</p>}
          {review && server && (
            <>
              <p>Review the PDF before continuing. Cancel to stop here.</p>
              <PdfReviewButton
                key={review.id}
                url={server.pdfPreviewUrl(run.id, review.id)}
              />
            </>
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
                {Object.entries(values).map(([field, value]) => {
                  const type = run.inspectionTypes?.[group]?.[field];
                  return (
                    <div key={field}>
                      <small>
                        {group === "iteration" ? display(field) : field}
                        {type && (
                          <span title={type}> · {type.split("\\").at(-1)}</span>
                        )}
                      </small>
                      <pre>{String(value)}</pre>
                    </div>
                  );
                })}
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
