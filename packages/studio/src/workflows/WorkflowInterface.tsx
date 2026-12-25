import { TargetWarning } from "../results/Results.js";
import { useState } from "react";
import { Plus, X, KeyRound, Copy, Plug } from "lucide-react";
import { same } from "@maduser/aldente-app/compositions";
import { find, type Values } from "@maduser/aldente-app/graph";
import { server, describe } from "../host/host.js";
import { Modal } from "../shared/Modal.js";
import type { Session } from "../graph/useProject.js";
import type { Manager } from "./useWorkflows.js";
import { message } from "../shared/message.js";
import type { Queue } from "../execution/useQueue.js";

type Side = "parameters" | "inputs" | "outputs";
const sides = ["parameters", "inputs", "outputs"] as const;
function fields(s: Session) {
  const { instance, values } = describe(s.doc);
  return s.doc.root.nodes.flatMap((node, index) => {
    const info = instance(s.doc.root, node);
    const defaults = values(node);
    const options = info.controls.map((c) => ({
      side: "parameters" as Side,
      port: c.key,
      label: c.label,
      initial: defaults[c.key],
      type: String("numeric" in c ? c.numeric : typeof defaults[c.key]),
    }));
    for (const side of ["inputs", "outputs"] as const) {
      for (const p of info[side]) {
        if (p.errorPort || p.signal === "$R") continue;
        if (side === "inputs" && info.controls.some((c) => c.key === p.id))
          continue;
        options.push({
          side,
          port: p.id,
          label: p.label,
          type: p.signal,
          initial: undefined,
        });
      }
    }
    return options
      .filter(
        (o) =>
          o.side === "outputs" ||
          !s.doc.root.cables.some(
            (c) => c.to.node === node.id && c.to.port === o.port,
          ),
      )
      .map((o) => ({
        ...o,
        target: { node: node.id, port: o.port },
        title: info.title + " · " + (index + 1),
        binding: s.doc.interface?.[o.side].find((b) =>
          same(b.target, { node: node.id, port: o.port }),
        ),
      }));
  });
}
function Access({ s, w }: { s: Session; w: Manager }) {
  const [token, setToken] = useState("");
  const [notice, info] = useState("");
  const [action, confirm] = useState("");
  if (
    !server ||
    !document.getElementById("root")?.hasAttribute("data-workflow-keys")
  )
    return null;
  const file = w.active;
  const path = location.origin + server.base + "/api/workflows/" + file.id;
  async function issue() {
    if (!server) return;
    try {
      if (action === "Revoke") {
        await server.revoke(file.id);
        setToken("");
        info("Key revoked.");
      } else {
        setToken((await server.issue(file.id)).token);
        info("Copy this key now. It is shown only once.");
      }
      confirm("");
    } catch (e) {
      s.report(message(e));
    }
  }
  return (
    <section className="access">
      <h4>Remote access</h4>
      <p>
        Calls use the last saved workflow. A key can run it and read its own
        results.
      </p>
      <code>POST {path}/runs</code>
      <button
        onClick={() =>
          void navigator.clipboard
            .writeText(path + "/runs")
            .catch((e) => s.report(message(e)))
        }
      >
        <Copy />
        Copy endpoint
      </button>
      {notice && <p role="status">{notice}</p>}
      {token && (
        <input
          aria-label="Workflow key"
          readOnly
          onFocus={(e) => e.target.select()}
          value={token}
        />
      )}
      {action ? (
        <>
          <p>
            {action === "Revoke"
              ? "Revoke access for this workflow?"
              : "Creating a key replaces any previous key. Share it only with trusted clients."}
          </p>
          <div>
            <button onClick={() => confirm("")}>Cancel</button>
            <button onClick={() => void issue()}>
              Confirm {action.toLowerCase()}
            </button>
          </div>
        </>
      ) : (
        <div>
          <button
            disabled={!file.saved || w.pending}
            onClick={() => confirm("Create")}
          >
            <KeyRound />
            Create key
          </button>
          <button disabled={!file.saved} onClick={() => confirm("Revoke")}>
            Revoke
          </button>
        </div>
      )}
    </section>
  );
}
export function WorkflowInterface({ s, w }: { s: Session; w: Manager }) {
  const options = fields(s);
  const [side, choose] = useState<Side>("parameters");
  const available = options.filter((o) => o.side === side && !o.binding);
  const [key, pick] = useState("");
  const field =
    available.find((o) => o.target.node + "/" + o.port === key) ?? available[0];
  const [name, rename] = useState("");
  function remove(side: Side, id: string) {
    s.edit((_, doc) => {
      const api = doc.interface;
      if (!api) return;
      api[side] = api[side].filter((b) => b.id !== id);
      if (sides.every((k) => !api[k].length)) delete doc.interface;
    });
  }
  return (
    <div className="contract">
      <p>
        Give controls, open sockets and outputs public names. Bindings are saved
        with the workflow.
      </p>
      {sides.map((k) =>
        s.doc.interface?.[k].length ? (
          <section key={k}>
            <h4>{k}</h4>
            {s.doc.interface[k].map((b) => {
              const node = find(s.doc.root, b.target.node);
              const info = describe(s.doc).spec(node.type);
              const item = options.find((o) => o.side === k && o.binding === b);
              return (
                <article key={b.id}>
                  <div>
                    <strong>{b.id}</strong>
                    <button
                      aria-label={"Remove " + b.id}
                      onClick={() => remove(k, b.id)}
                    >
                      <X />
                    </button>
                  </div>
                  <small>
                    {item?.title ?? info.title} / {item?.label ?? b.target.port}
                  </small>
                </article>
              );
            })}
          </section>
        ) : null,
      )}
      <h4>New binding</h4>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!field) return;
          const id = name.trim();
          if (
            s.edit((_, doc) => {
              const api = (doc.interface ??= {
                parameters: [],
                outputs: [],
                inputs: [],
              });
              api[side].push({ id, target: field.target });
            })
          ) {
            rename("");
            pick("");
          }
        }}
      >
        <select
          aria-label="Binding kind"
          value={side}
          onChange={(e) => {
            choose(e.target.value as Side);
            rename("");
            pick("");
          }}
        >
          <option value="parameters">Control</option>
          <option value="inputs">Input socket</option>
          <option value="outputs">Output</option>
        </select>
        {field ? (
          <>
            <select
              aria-label="Binding target"
              value={field.target.node + "/" + field.port}
              onChange={(e) => pick(e.target.value)}
            >
              {available.map((o) => (
                <option
                  key={o.target.node + "/" + o.port}
                  value={o.target.node + "/" + o.port}
                >
                  {o.title} / {o.label}
                </option>
              ))}
            </select>
            <input
              required
              maxLength={64}
              pattern="[a-zA-Z][a-zA-Z0-9_]*"
              placeholder="Public name"
              aria-label="Public name"
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <button className="run">
              <Plus />
              Expose
            </button>
          </>
        ) : (
          <p>No available {side} in the root graph.</p>
        )}
      </form>
      <Access w={w} s={s} />
    </div>
  );
}

export function QueueOptions({ s, q }: { s: Session; q: Queue }) {
  const [copies, count] = useState("1");
  const [next, prioritize] = useState(false);
  const [debug, arm] = useState(true);
  const [inputs, update] = useState<Values>(() => {
    const recovered = q.recovered();
    return Object.fromEntries(
      Object.entries(recovered).filter(([name]) =>
        [
          ...(s.doc.interface?.inputs ?? []),
          ...(s.doc.interface?.parameters ?? []),
        ].some((b) => b.id === name),
      ),
    );
  });
  return (
    <Modal title="Queue workflow" close={() => q.options(false)}>
      <form
        className="contract run-options"
        onSubmit={(e) => {
          e.preventDefault();
          void q.submit(inputs, Number(copies), next, debug);
        }}
      >
        {fields(s).map(({ binding, side, type, initial }) => {
          if (!binding || side === "outputs") return null;
          const id = binding.id;
          const num = ["int", "float", "number"].includes(type);
          return (
            <label key={id}>
              {id}
              {type === "bool" || type === "boolean" ? (
                <select
                  value={String(inputs[id] ?? initial ?? "")}
                  required
                  onChange={(e) =>
                    update({ ...inputs, [id]: e.target.value === "true" })
                  }
                >
                  <option disabled value="">
                    Select…
                  </option>
                  <option>true</option>
                  <option>false</option>
                </select>
              ) : (
                <input
                  type={num ? "number" : "text"}
                  required={num || initial === undefined}
                  step={type === "int" ? 1 : "any"}
                  value={String(inputs[id] ?? initial ?? "")}
                  onChange={(e) =>
                    update({
                      ...inputs,
                      [id]:
                        num && e.target.value !== ""
                          ? e.target.valueAsNumber
                          : e.target.value,
                    })
                  }
                />
              )}
            </label>
          );
        })}
        <label>
          Copies
          <input
            type="number"
            min="1"
            max="20"
            required
            value={copies}
            onChange={(e) => count(e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={next}
            onChange={(e) => prioritize(e.target.checked)}
          />{" "}
          Queue next
        </label>
        <label>
          <input
            type="checkbox"
            checked={debug}
            onChange={(e) => arm(e.target.checked)}
          />{" "}
          Use breakpoints
        </label>
        <TargetWarning doc={s.doc} inputs={inputs} />
        <button className="run">
          <Plug />
          Queue {Number(copies) > 1 ? copies + " copies" : "workflow"}
        </button>
      </form>
    </Modal>
  );
}
