import type { ReactNode } from "react";
import type { Viewport } from "@xyflow/react";
import type { Point, Endpoint, Cable } from "../compositions.js";
import type {
  Arrangement,
  LayoutOptions,
  Size,
  Bounds,
} from "../layout/layout.js";
export type { Viewport };
export type Port = {
  id: string;
  label: string;
  color: string;
  at?: Point;
};
export type Card = {
  id: string;
  position: Point;
  title: string;
  backdrop?: boolean;
  fixedOpen?: boolean;
  members?: readonly string[];
  headerAction?: ReactNode;
  warning?: string | undefined;
  inputs: Port[];
  outputs: Port[];
  bottomPorts?: readonly string[] | undefined;
  width: number;
  size?: Size | undefined;
  collapsed?: boolean | undefined;
  minimum?: Size;
  tint?: string;
  body: ReactNode;
  portsBelow?: boolean;
  custom?: { height: number; drag: Point & { width: number; height: number } };
};
export type EditorAPI = {
  bounds: () => Bounds[];
  viewport: () => Viewport;
  restore: (v: Viewport) => void;
  arrange: (action: Arrangement) => void;
  fitSelection: () => void;
  fit: () => void;
  zoom: (factor: number) => void;
  toGraph: (screen: Point) => Point;
};
/** A drag released on an empty area. Only the consumer may create or wire a node. */
export type CableDrop = {
  origin: Endpoint;
  direction: "input" | "output";
  screen: Point;
  position: Point;
};
export type EditorProps = {
  cards: Card[];
  layout?: LayoutOptions;
  onCollapse?: (id: string, collapsed: boolean) => void;
  onResize?: (id: string, position: Point, size?: Size) => void;
  onWaypoints?: (cable: Cable, points: Point[]) => void;
  cables: Cable[];
  selection: string[];
  onSelect: (ids: string[]) => void;
  onMove: (changes: Map<string, Point>) => void;
  /** Alt-drag commits once, with source IDs and one snapped graph-space translation. */
  onDuplicate?: (ids: string[], offset: Point) => void;
  onConnect: (c: Cable) => void;
  onDisconnect: (input: Endpoint) => void;
  inspection?: (
    c: Cable,
  ) => { label: string; state: "active" | "inactive" | "unknown" } | undefined;
  hint?: (c: Cable) => boolean;
  onOpen?: (id: string) => void;
  onMenu?: (screen: Point, node?: string) => void;
  onAdd?: (position: Point, screen: Point) => void;
  onCableDrop?: (drop: CableDrop) => void;
  initialView?: Viewport | undefined;
  onView?: (view: Viewport) => void;
  api?: (api: EditorAPI) => void;
  cull?: boolean;
};
