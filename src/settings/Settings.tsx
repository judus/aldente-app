import { useState } from "react";
import { Keyboard, Grid2X2, Plus, RotateCcw, Search, X } from "lucide-react";
import {
  actions,
  commands,
  keys,
  combination,
  formatKey,
  type Action,
  type Bindings,
  type useShortcuts,
} from "./shortcuts.js";
import {
  DisplaySettings,
  GridSettings,
  type LayoutPreferences,
} from "../canvas/LayoutTools.js";
import { Modal } from "../shared/Modal.js";
import "./settings.css";

type Shortcuts = ReturnType<typeof useShortcuts>;
type Recording = { id: Action; index: number };

function ShortcutsPage({ map, update, warning }: Shortcuts) {
  const [filter, search] = useState("");
  const [recording, record] = useState<Recording>();
  const [error, report] = useState("");
  const [reset, confirmReset] = useState(false);
  const visible = actions.filter((id) =>
    [commands[id].title, commands[id].group, ...keys(map, id).map(formatKey)]
      .join(" ")
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  function save(next: Bindings) {
    try {
      update(next);
      report("");
      confirmReset(false);
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      report(e.message);
    }
  }
  function edit(id: Action, index: number, key?: string) {
    const values = keys(map, id).slice();
    if (key) values[index] = key;
    else values.splice(index, 1);
    save({ ...map, [id]: values });
  }
  function restore(id: Action) {
    const next = { ...map };
    delete next[id];
    save(next);
  }
  return (
    <>
      <div className="settings-tools">
        <label>
          <Search />
          <input
            type="search"
            aria-label="Search shortcuts"
            placeholder="Search shortcuts"
            value={filter}
            onChange={(e) => {
              search(e.target.value);
              report("");
            }}
          />
        </label>
        {reset ? (
          <>
            <button onClick={() => confirmReset(false)}>Cancel</button>
            <button className="danger" onClick={() => save({})}>
              Confirm reset
            </button>
          </>
        ) : (
          <button onClick={() => confirmReset(true)}>
            <RotateCcw />
            Reset all
          </button>
        )}
      </div>
      {warning && <p role="alert">{warning}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="shortcut-list">
        {!visible.length && <p>No matching shortcuts.</p>}
        {visible.map((id, i) => {
          const { group, title } = commands[id];
          const current = keys(map, id);
          const previous = visible[i - 1];
          return (
            <div key={id}>
              {(!previous || commands[previous].group !== group) && (
                <h3>{group}</h3>
              )}
              <div className="shortcut-row">
                <span>{title}</span>
                {Array.from(
                  { length: Math.min(2, current.length + 1) },
                  (_, index) => {
                    const key = current[index];
                    const active =
                      recording?.id === id && recording.index === index;
                    const label = key
                      ? "Change " + title + " " + formatKey(key)
                      : "Assign " + title;
                    return (
                      <div className="shortcut-key" key={index}>
                        <button
                          title={label}
                          aria-label={label}
                          aria-pressed={active}
                          onClick={(e) => {
                            e.currentTarget.focus();
                            record(active ? undefined : { id, index });
                            report("");
                            confirmReset(false);
                          }}
                          onBlur={() => {
                            if (active) record(undefined);
                          }}
                          onKeyDown={(e) => {
                            if (!active || e.key === "Tab") return;
                            e.preventDefault();
                            e.stopPropagation();
                            if (e.key === "Escape") {
                              record(undefined);
                              report("");
                              return;
                            }
                            if (
                              e.repeat ||
                              ["Shift", "Control", "Alt", "Meta"].includes(
                                e.key,
                              )
                            )
                              return;
                            const value = combination(e.nativeEvent);
                            if (!value) {
                              report(
                                "Choose another key. This shortcut is reserved or unsupported.",
                              );
                              return;
                            }
                            record(undefined);
                            edit(id, index, value);
                          }}
                        >
                          {active ? (
                            "Press keys…"
                          ) : key ? (
                            <kbd>{formatKey(key)}</kbd>
                          ) : current.length ? (
                            <Plus />
                          ) : (
                            "Unassigned"
                          )}
                        </button>
                        {key && (
                          <button
                            aria-label={"Clear " + title + " " + formatKey(key)}
                            title="Clear shortcut"
                            onClick={() => edit(id, index)}
                          >
                            <X />
                          </button>
                        )}
                      </div>
                    );
                  },
                )}
                <button
                  aria-label={"Reset " + title}
                  title="Restore default"
                  disabled={!Object.hasOwn(map, id)}
                  onClick={() => restore(id)}
                >
                  <RotateCcw />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <small>
        Click a shortcut and press new keys. Esc cancels recording. Changes are
        saved in this browser.
      </small>
    </>
  );
}

export function Settings({
  layout: preferences,
  shortcuts,
  close,
}: {
  layout: LayoutPreferences;
  shortcuts: Shortcuts;
  close: () => void;
}) {
  const [canvas, show] = useState(false);
  return (
    <Modal title="Settings" close={close}>
      <div className="settings">
        <div className="settings-menu">
          <button aria-pressed={!canvas} onClick={() => show(false)}>
            <Keyboard />
            Shortcuts
          </button>
          <button aria-pressed={canvas} onClick={() => show(true)}>
            <Grid2X2 />
            Canvas
          </button>
        </div>
        <section>
          {canvas ? (
            <div className="canvas-options">
              <h3>Snapping and alignment</h3>
              <label>
                <input
                  type="checkbox"
                  checked={preferences.layout.snap}
                  onChange={() =>
                    preferences.update({ snap: !preferences.layout.snap })
                  }
                />
                Enable snapping
              </label>
              <GridSettings {...preferences} />
              <p>
                Grid snapping applies to placement, moves, resize handles and
                cable waypoints. Guides snap moving nodes to edges, centers and
                sockets.
              </p>
              <h3>Appearance</h3>
              <DisplaySettings {...preferences} />
              <p>
                Canvas preferences apply to all workflows in this browser. The
                magnet beside zoom switches snapping on or off.
              </p>
              {preferences.warning && <p role="alert">{preferences.warning}</p>}
            </div>
          ) : (
            <ShortcutsPage {...shortcuts} />
          )}
        </section>
      </div>
    </Modal>
  );
}
