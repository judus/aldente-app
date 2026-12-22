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
  | { kind: "line" | "text"; initial: string }
  | { kind: "toggle"; initial: boolean }
  | { kind: "menu" | "cycle"; options: string[]; initial: string }
);
export type Socket = {
  id: string;
  label: string;
  signal: string;
  assignableTo?: string[];
};
export type Spec = {
  error?: Socket;
  category: string;
  title: string;
  inputs: Socket[];
  outputs: Socket[];
  controls: Control[];
  layout?: Layout[];
};
