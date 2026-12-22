import { Field } from "@werft/graph-web";
import type { Control, Values } from "@werft/poster-engine";
export type SetField = (key: string, value: number | string | boolean) => void;
export function Controls({
  list,
  v,
  set,
}: {
  list: Control[];
  v: Values;
  set: SetField;
}) {
  return list.map((c) => {
    const field = {
      label: c.label,
      onChange: (x: number | string | boolean) => set(c.key, x),
    };
    switch (c.kind) {
      case "toggle":
        return (
          <Field
            key={c.key}
            {...field}
            kind="toggle"
            value={Boolean(v[c.key])}
          />
        );
      case "integer":
        return (
          <Field
            key={c.key}
            {...field}
            kind="integer"
            value={Number(v[c.key])}
            min={c.min}
            max={c.max}
          />
        );
      case "line":
      case "text":
        return (
          <Field
            key={c.key}
            {...field}
            kind={c.kind}
            value={String(v[c.key])}
            maxLength={120}
          />
        );
      case "menu":
      case "cycle":
        return (
          <Field
            key={c.key}
            {...field}
            kind={c.kind}
            value={String(v[c.key])}
            options={c.options}
          />
        );
    }
  });
}
