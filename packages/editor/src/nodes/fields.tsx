import { useState, type PointerEvent } from "react";
type Shared = { label: string };
type Typed<T> = { value: T; onChange: (value: T) => void };
export type FieldProps = Shared &
  (
    | ({ kind: "toggle" } & Typed<boolean>)
    | ({ kind: "integer"; min: number; max: number } & Typed<number>)
    | ({ kind: "cycle" | "menu"; options: readonly string[] } & Typed<string>)
    | ({ kind: "line" | "text"; maxLength?: number } & Typed<string>)
  );
function Integer(p: Extract<FieldProps, { kind: "integer" }>) {
  const [draft, set] = useState<string>();
  function change(v: number) {
    const next = Math.min(p.max, Math.max(p.min, Math.round(v)));
    if (next !== p.value) p.onChange(next);
  }
  function start(e: PointerEvent<HTMLSpanElement>) {
    if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId);
  }
  return (
    <>
      <span
        className="aldente-scrub"
        onPointerDown={start}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId) && e.movementX)
            change(p.value + e.movementX);
        }}
      >
        {p.label}
      </span>
      <input
        aria-label={p.label}
        type="number"
        min={p.min}
        max={p.max}
        value={draft ?? p.value}
        onChange={(e) => {
          set(e.target.value);
          if (e.target.validity.valid && e.target.value !== "")
            change(e.target.valueAsNumber);
        }}
        onBlur={(e) => {
          if (e.target.value !== "") change(e.target.valueAsNumber);
          set(undefined);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      {[-1, 1].map((d) => (
        <button
          type="button"
          key={d}
          aria-label={(d > 0 ? "Increase " : "Decrease ") + p.label}
          onClick={() => change(p.value + d)}
        >
          {d > 0 ? "+" : "−"}
        </button>
      ))}
    </>
  );
}
export function Field(p: FieldProps) {
  const attr = { "aria-label": p.label };
  const input = () => {
    switch (p.kind) {
      case "integer":
        return <Integer {...p} />;
      case "toggle":
        return (
          <button
            type="button"
            {...attr}
            role="switch"
            aria-checked={p.value}
            onClick={() => p.onChange(!p.value)}
          >
            <svg viewBox="0 0 34 19" aria-hidden="true">
              <rect width="34" height="19" rx="9.5" />
              <circle cx={p.value ? 24.5 : 9.5} cy="9.5" r="6.5" />
            </svg>
          </button>
        );
      case "line":
        return (
          <input
            {...attr}
            maxLength={p.maxLength}
            title={p.value}
            value={p.value}
            onChange={(e) => p.onChange(e.target.value)}
          />
        );
      case "text":
        return (
          <textarea
            {...attr}
            maxLength={p.maxLength}
            rows={3}
            value={p.value}
            onChange={(e) => p.onChange(e.target.value)}
          />
        );
      case "menu":
        return (
          <select
            {...attr}
            value={p.value}
            onChange={(e) => p.onChange(e.target.value)}
          >
            {p.options.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        );
      case "cycle":
        return [-1, 1].map((d) => (
          <span key={d}>
            {d === 1 && p.value}
            <button
              type="button"
              aria-label={(d === 1 ? "Next " : "Previous ") + p.label}
              onClick={() => {
                const next = p.options.at(
                  (p.options.indexOf(p.value) + d) % p.options.length,
                );
                if (next !== undefined) p.onChange(next);
              }}
            >
              {d === 1 ? "›" : "‹"}
            </button>
          </span>
        ));
    }
  };
  return (
    <div className={"aldente-field nodrag " + p.kind}>
      {p.kind !== "integer" && <span title={p.label}>{p.label}</span>}
      {input()}
    </div>
  );
}
