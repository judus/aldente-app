import { z } from "zod";
import {
  route,
  maxTextLength,
  isHexColor,
  type Layout,
} from "@maduser/aldente/graph";

export const name = z.string().min(1);
const socket = z.strictObject({
  id: name,
  label: name,
  signal: name,
  alternatives: z.array(name).default([]),
});
const output = socket.extend({
  assignableTo: z.array(name),
  ancestors: z.array(z.tuple([name], name)).default([]),
});
const field = { key: name, label: name, connectable: z.boolean() };
const layout: z.ZodType<Layout> = z.lazy(() =>
  z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("field"), key: name }),
    z.strictObject({ kind: z.literal("separator") }),
    z.strictObject({
      kind: z.literal("row"),
      children: z.array(layout).min(1),
    }),
    z.strictObject({
      kind: z.literal("group"),
      label: name,
      collapsed: z.boolean(),
      children: z.array(layout).min(1),
    }),
  ]),
);

export const className = z.string().regex(/^[A-Z][A-Za-z0-9]{0,55}$/);
const spec = z.strictObject({
  source: className.optional(),
  title: name,
  category: name,
  inputs: z.array(socket),
  bottomPorts: z.array(name),
  routing: z
    .strictObject({
      kind: z.enum(["inputs", "cases", "map"]),
      rows: z.array(route).min(1).max(32),
    })
    .nullable(),
  error: output,
  outputs: z.array(
    z.union([
      output,
      output.extend({
        conditional: z.literal(true),
        group: name.nullable(),
      }),
    ]),
  ),
  layout: z.array(layout),
  controls: z.array(
    z.discriminatedUnion("kind", [
      z.strictObject({
        ...field,
        kind: z.enum(["slider", "knob", "number"]),
        numeric: z.enum(["int", "float"]),
        min: z.number(),
        max: z.number(),
        step: z.number().positive(),
        initial: z.number(),
      }),
      z.strictObject({
        ...field,
        kind: z.literal("dropdown"),
        options: z.array(z.strictObject({ value: name, label: name })).min(1),
        initial: name,
      }),
      z.strictObject({
        ...field,
        kind: z.literal("color"),
        initial: z.string().refine(isHexColor),
      }),
      z.strictObject({
        ...field,
        kind: z.enum(["text", "line"]),
        initial: z.string().max(maxTextLength),
        maxLength: z.int().min(1).max(maxTextLength),
      }),
      z.strictObject({
        ...field,
        kind: z.literal("toggle"),
        initial: z.boolean(),
      }),
    ]),
  ),
});
const nodeType = z.string().regex(/^[a-z][a-z0-9_]{0,55}_v[1-9][0-9]{0,5}$/);
export const definitions = z.record(nodeType, spec);
export const file = z.strictObject({
  name: className,
  source: name,
  revision: z.string().regex(/^[a-f0-9]{64}$/),
});
export const writeResult = file.extend({ type: nodeType, spec });
const results = z.array(
  z.strictObject({
    id: name,
    title: name,
    value: z.union([z.string(), z.boolean(), z.number()]),
    preview: z.boolean().optional(),
  }),
);
export type ScalarResult = z.infer<typeof results>[number];

export const summary = z.object({
  id: z.uuid(),
  workflow: z.uuid(),
  name,
  status: z.enum([
    "queued",
    "running",
    "pausing",
    "paused",
    "resuming",
    "stepping",
    "cancelling",
    "cancelled",
    "failed",
    "completed",
    "completed_with_errors",
  ]),
  done: z.int(),
  total: z.int(),
  revision: z.int(),
  node: name.nullable(),
  phase: name.nullable(),
  error: name.nullable(),
  created: name,
});
export const savedResult = z.object({
  id: z.uuid(),
  workflow: name,
  node: name,
  path: name,
  created: name,
  bytes: z.int().nonnegative().nullable(),
  recovery: z.enum(["off", "embedded", "sidecar"]),
  sidecar: z.boolean(),
});
export type SavedResult = z.infer<typeof savedResult>;
const observations = z.record(
  name,
  z.union([z.string(), z.number(), z.boolean()]),
);
const captureEntry = z.object({
  node: name,
  path: z.array(z.object({ loop: name, index: z.int(), count: z.int() })),
  ms: z.number().nullable(),
  state: z.enum(["executed", "skipped", "unhandled", "routed"]),
  inputs: observations,
  outputs: observations,
});
export type CaptureEntry = z.infer<typeof captureEntry>;
export const detail = summary.extend({
  capture: z
    .object({
      entries: z.array(captureEntry),
      limited: z.boolean(),
      expires: z.int(),
    })
    .nullable(),
  trace: z.record(name, z.enum(["skipped", "routed", "unhandled"])),
  files: z.array(savedResult),
  pdfPreviews: z.array(z.object({ id: z.uuid(), node: name })),
  breakpoints: z.record(name, name),
  outputs: results,
  inspection: z
    .record(
      name,
      z.union([
        z.record(name, z.union([z.string(), z.number(), z.boolean()])),
        z.array(z.never()),
      ]),
    )
    .nullable(),
});
export type Run = z.infer<typeof summary>;
export type RunDetail = z.infer<typeof detail>;
