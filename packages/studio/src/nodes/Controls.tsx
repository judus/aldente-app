import { Field, InputSlot } from "@maduser/aldente-app/editor";
import {
  accepts,
  isHexColor,
  type Layout,
  type Spec,
  type Control,
  type Values,
  type Scene,
} from "@maduser/aldente-app/graph";
import { useState, type ReactNode } from "react";
import "./controls.css";

export type SetField = (key: string, value: number | string | boolean) => void;

export function Dial({
  label,
  value,
  min,
  max,
  step,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  change: (value: number) => void;
}) {
  const angle = (270 * (value - min)) / (max - min) - 135;
  return (
    <label className="dial">
      <span className="ticks">
        <span
          className="knob"
          style={{ transform: "rotate(" + angle + "deg)" }}
        />
      </span>
      <span>
        {label} · {value}
      </span>
      <input
        type="range"
        aria-label={label}
        title={String(value)}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(e.target.valueAsNumber)}
      />
    </label>
  );
}

function ColorField({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (next: string) => void;
}) {
  const [draft, edit] = useState<string>();
  function commit(next: string) {
    if (isHexColor(next)) {
      edit(undefined);
      change(next.toUpperCase());
    } else edit(next);
  }
  return (
    <div className="aldente-field color">
      <span title={label}>{label}</span>
      <input
        type="text"
        aria-label={label}
        spellCheck={false}
        autoComplete="off"
        maxLength={7}
        value={draft ?? value}
        aria-invalid={draft !== undefined}
        title="Use #RRGGBB"
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            edit(undefined);
            e.currentTarget.blur();
          }
          if (e.key === "Enter" && draft === undefined) e.currentTarget.blur();
        }}
        onBlur={() => edit(undefined)}
      />
      <input
        type="color"
        aria-label={"Pick " + label}
        value={value}
        onChange={(e) => commit(e.currentTarget.value)}
      />
    </div>
  );
}
function widget(c: Control, v: Values, set: SetField) {
  const field = {
    label: c.label,
    onChange: (x: number | string | boolean) => set(c.key, x),
  };
  const value = v[c.key];
  switch (c.kind) {
    case "toggle":
      return <Field {...field} kind="toggle" value={Boolean(value)} />;
    case "integer":
      return (
        <Field
          {...field}
          kind="integer"
          value={Number(value)}
          min={c.min}
          max={c.max}
        />
      );
    case "color":
      return (
        <ColorField
          label={c.label}
          value={String(value)}
          change={field.onChange}
        />
      );
    case "line":
    case "text":
      return (
        <Field
          {...field}
          kind={c.kind}
          value={String(value)}
          maxLength={c.maxLength}
        />
      );
    case "menu":
    case "cycle":
      return (
        <Field
          {...field}
          kind={c.kind}
          value={String(value)}
          options={c.options}
        />
      );
    case "dropdown":
      return (
        <label className="aldente-field">
          <span title={c.label}>{c.label}</span>
          <select
            aria-label={c.label}
            value={String(value)}
            onChange={(e) => field.onChange(e.target.value)}
          >
            {c.options.map((o) => (
              <option value={o.value} key={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      );
    case "knob":
      return (
        <Dial
          label={c.label}
          min={c.min}
          max={c.max}
          step={c.step}
          value={Number(value)}
          change={field.onChange}
        />
      );
    case "slider":
      return (
        <label className="aldente-field schema-slider">
          <span title={c.label}>{c.label}</span>
          <input
            type="range"
            aria-label={c.label}
            min={c.min}
            max={c.max}
            step={c.step}
            value={Number(value)}
            onChange={(e) => field.onChange(e.target.valueAsNumber)}
          />
          <output>{value}</output>
        </label>
      );
    case "number":
      return (
        <label className="aldente-field">
          <span title={c.label}>{c.label}</span>
          <input
            type="number"
            aria-label={c.label}
            min={c.min}
            max={c.max}
            step={c.step}
            defaultValue={Number(value)}
            key={String(value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            onBlur={(e) => {
              const next = e.currentTarget.valueAsNumber;
              if (accepts(c, next)) field.onChange(next);
              else e.currentTarget.value = String(value);
            }}
          />
        </label>
      );
  }
}

export function Controls({
  inlineInputs = false,
  spec,
  graph,
  id,
  v,
  set,
}: {
  inlineInputs?: boolean;
  spec: Spec;
  graph: Scene;
  id: string;
  v: Values;
  set: SetField;
}) {
  const fields = new Map(spec.controls.map((c) => [c.key, c]));
  function render(element: Layout, index: number): ReactNode {
    switch (element.kind) {
      case "field": {
        const c = fields.get(element.key);
        if (!c) throw Error("Unknown control " + element.key);
        const input = c.connectable && spec.inputs.some((p) => p.id === c.key);
        const connected =
          input &&
          graph.cables.some((w) => w.to.node === id && w.to.port === c.key);
        return (
          <div
            className="schema-field nodrag"
            key={element.key}
            title={
              connected
                ? "Connected · Unplug to edit the stored value"
                : undefined
            }
          >
            {inlineInputs && input && <InputSlot id={c.key} />}
            <fieldset disabled={connected}>{widget(c, v, set)}</fieldset>
            {!inlineInputs && connected && <small>Connected</small>}
          </div>
        );
      }
      case "separator":
        return <hr key={index} />;
      case "row":
        return (
          <div key={index} className="schema-row">
            {element.children.map(render)}
          </div>
        );
      case "group":
        return (
          <details key={index} open={!element.collapsed}>
            <summary className="nodrag">{element.label}</summary>
            <div className="schema-stack">{element.children.map(render)}</div>
          </details>
        );
    }
  }
  if (!fields.size && !spec.layout?.length) return null;
  const layout =
    spec.layout ??
    spec.controls.map(({ key }) => ({ kind: "field" as const, key }));
  return <div className="schema-stack">{layout.map(render)}</div>;
}
