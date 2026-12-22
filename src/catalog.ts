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
export const schemes = {
  Fjord: ["#0d3045", "#3282a1", "#ffad6b", "#75ddf5"],
  Lagoon: ["#052e37", "#1c8d81", "#fae9ac", "#63efce"],
  Dusk: ["#27183c", "#664b8a", "#fa8788", "#f3baff"],
  Ink: ["#151b22", "#434e58", "#eeeeea", "#abb8c1"],
} as const;
export type Signal = "text" | "palette" | "waves";
export type Socket = {
  id: string;
  label: string;
  signal: string;
  assignableTo?: string[];
};
export type Spec = {
  category: string;
  title: string;
  inputs: Socket[];
  outputs: Socket[];
  controls: Control[];
  layout?: Layout[];
};
const names = { text: "Text layer", palette: "Palette", waves: "Wave field" };
const socket = (signal: Signal): Socket => ({
  id: signal,
  label: names[signal],
  signal,
});
function source(signal: Signal, label: string, controls: Control[]): Spec {
  return {
    category: "Poster studio",
    title: names[signal],
    inputs: [],
    outputs: [{ ...socket(signal), label }],
    controls,
  };
}
export const catalog: Record<string, Spec> = {
  text: source("text", "Type", [
    { key: "caps", label: "All caps", kind: "toggle", initial: false },
    {
      key: "size",
      label: "Size",
      kind: "integer",
      min: 12,
      max: 80,
      initial: 47,
    },
    {
      key: "align",
      label: "Align",
      kind: "cycle",
      initial: "Left",
      options: ["Left", "Center", "Right"],
    },
    {
      key: "face",
      label: "Typeface",
      kind: "menu",
      initial: "Sans",
      options: ["Sans", "Serif", "Mono"],
    },
    {
      key: "series",
      label: "Series",
      kind: "line",
      initial: "Field recordings   /   01",
    },
    { key: "title", label: "Title", kind: "text", initial: "North\nAtlantic" },
  ]),
  palette: source("palette", "Colors", [
    {
      key: "scheme",
      label: "Scheme",
      kind: "cycle",
      initial: "Fjord",
      options: Object.keys(schemes),
    },
    { key: "sun", label: "Sun", kind: "toggle", initial: true },
  ]),
  waves: source("waves", "Waves", [
    {
      key: "height",
      label: "Height",
      kind: "integer",
      min: 0,
      max: 60,
      initial: 26,
    },
    {
      key: "frequency",
      label: "Frequency",
      kind: "integer",
      min: 1,
      max: 20,
      initial: 6,
    },
    {
      key: "spacing",
      label: "Spacing",
      kind: "integer",
      min: 2,
      max: 15,
      initial: 4,
    },
  ]),
  print: {
    category: "Poster studio",
    title: "Print preview",
    inputs: [socket("palette"), socket("text"), socket("waves")],
    outputs: [],
    controls: [],
  },
};
