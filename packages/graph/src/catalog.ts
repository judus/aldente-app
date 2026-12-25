import type { Route } from "./schema.js";
export type Layout =
  | { kind: "field"; key: string }
  | { kind: "row"; children: Layout[] }
  | { kind: "group"; label: string; collapsed: boolean; children: Layout[] }
  | { kind: "separator" };
export type Control = { key: string; label: string; connectable?: boolean } & (
  | {
      kind: "slider" | "knob" | "number";
      min: number;
      max: number;
      step: number;
      numeric: "int" | "float";
      initial: number;
    }
  | {
      kind: "dropdown";
      options: { value: string; label: string }[];
      initial: string;
    }
  | { kind: "integer"; min: number; max: number; initial: number }
  | { kind: "line" | "text"; initial: string; maxLength: number }
  | { kind: "toggle"; initial: boolean }
  | { kind: "color"; initial: string }
  | { kind: "menu" | "cycle"; options: string[]; initial: string }
);
export type Socket = {
  unresolved?: true;
  id: string;
  label: string;
  signal: string;
  assignableTo?: string[];
  ancestors?: [string, ...string[]][];
  errorPort?: true;
  variable?: true;
  alternatives?: string[];
  conditional?: boolean;
  group?: string | null;
};
export type Spec = {
  /** Exposed controls whose implementation is unavailable in the editor. */
  unresolvedParameters?: string[];
  bottomPorts?: string[];
  error?: Socket;
  routing?: { kind: "inputs" | "cases" | "map"; rows: Route[] } | null;
  typeOptions?: string[];
  category: string;
  title: string;
  inputs: Socket[];
  outputs: Socket[];
  controls: Control[];
  layout?: Layout[];
};

/** Events emitted by a local execution host. */
export type Effect =
  | { kind: "preview"; id: string; value: string | Uint8Array }
  | { kind: "output" | "log"; id: string; title: string; value: string }
  | { kind: "file"; id: string; path: string; data: Blob; sidecar?: string }
  | { kind: "review"; id: string }
  | { kind: "display"; id: string; value: unknown };
