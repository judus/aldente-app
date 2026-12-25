import { control, layout, nodeType } from "./nodeSchemas.js";
import { z } from "zod";
import { route } from "@maduser/aldente-app/graph";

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
  controls: z.array(control),
});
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
  details: z.array(z.object({ title: name, body: z.string() })).optional(),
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
  inspectionTypes: z.record(name, z.record(name, name)).nullish(),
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
