import type { ComponentType, ReactNode } from "react";
import type { Extension } from "@codemirror/state";
import type {
  Block,
  Effect,
  Project,
  Scene,
  Spec,
  Values,
} from "@maduser/aldente-app/graph";
import type { SetField } from "../nodes/Controls.js";
import type { Workspace } from "../workflows/workflows.js";
import type { Manager } from "../workflows/useWorkflows.js";

type Draft = { name: string; source: string; revision: string | null };
export type Installed = Draft & {
  revision: string;
  code: string;
  schema: unknown;
};
type Compiled = { code: string; schema: unknown };
export interface Compiler {
  extensions(): Extension;
  build(source: string): Promise<{
    issues: { from: number; to: number; message: string }[];
    compiled?: Compiled;
  }>;
  dispose(): void;
}
export interface NodeLibrary {
  readonly language: "TypeScript";
  readonly extension: "ts";
  template(name: string, starter: string): Draft;
  readSource(file: File): Promise<Draft>;
  openCompiler(): Compiler;
  sourceName(type: string): string | undefined;
  source(name: string): Promise<Draft>;
  restore(
    rows: unknown[],
    persist: (file: Installed, previous: string | null) => Promise<void>,
  ): void;
  install(
    source: string,
    compiled: Compiled,
    previous: Draft,
    space: Workspace,
  ): Promise<Draft & { type: string }>;
}

export type CardBody = (
  node: Block,
  definition: Spec,
  values: Values,
  set: SetField,
) => ReactNode;
export interface BrowserHost {
  catalog: Record<string, Spec>;
  nodes: NodeLibrary;
  initial(): Project;
  run(
    doc: Project,
    receive: (event: Effect) => void,
  ): { done: Promise<void>; cancel(): void; resume(): void };
  widths: Record<string, number>;
  tints: Record<string, string>;
  inks: Record<string, string>;
  cards(doc: Project): CardBody;
  beforeControls(
    node: Block,
    graph: Scene,
    values: Values,
    set: SetField,
  ): ReactNode;
  swatches(type: string, values: Values): ReactNode;
  Gallery: ComponentType<{
    data: unknown;
    index: number;
    show: (() => void) | undefined;
  }>;
  Examples: ComponentType<{ workflows: Manager }>;
}
