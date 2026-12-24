import { z } from "zod";
import {
  graphEngine,
  route,
  maxTextLength,
  isHexColor,
  type Layout,
} from "@werft/graph-model";

const name = z.string().min(1);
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

const className = z.string().regex(/^[A-Z][A-Za-z0-9]{0,55}$/);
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
const definitions = z.record(nodeType, spec);
const file = z.strictObject({
  name: className,
  source: name,
  revision: z.string().regex(/^[a-f0-9]{64}$/),
});
const writeResult = file.extend({ type: nodeType, spec });
export class SourceError extends Error {
  constructor(
    message: string,
    readonly line?: number,
  ) {
    super(message);
  }
}
const results = z.array(
  z.strictObject({
    id: name,
    title: name,
    value: z.union([z.string(), z.boolean(), z.number()]),
    preview: z.boolean().optional(),
  }),
);
export type ScalarResult = z.infer<typeof results>[number];

const summary = z.object({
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
const savedResult = z.object({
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
const detail = summary.extend({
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
export class StudioClient {
  constructor(
    readonly base: string,
    private token: string,
  ) {
    if (
      !base.startsWith("/") ||
      new URL(base, location.origin).origin !== location.origin ||
      !token
    )
      throw Error("Invalid Studio connection");
  }
  private async send(
    path: string,
    method: string,
    body?: unknown,
    revision?: string,
  ) {
    const headers = new Headers({
      Accept: "application/json",
      "X-CSRF-TOKEN": this.token,
    });
    if (revision) headers.set("X-Werft-Revision", revision);
    if (body !== undefined) headers.set("Content-Type", "application/json");
    const res = await fetch(this.base + "/" + path, {
      method,
      headers,
      mode: "same-origin",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if ([401, 419].includes(res.status))
      throw Error("Session expired. Export pending edits and sign in again.");
    if (
      path.startsWith("sources/") &&
      (res.status === 409 || res.status === 422)
    ) {
      const error = z
        .object({ message: name, line: z.int().positive().optional() })
        .parse(await res.json());
      throw new SourceError(error.message, error.line);
    }
    if (res.status === 409 && path.startsWith("runs/"))
      throw Error("Run state changed. Try again.");
    if (res.status === 409)
      throw Error(
        "Another session changed this workspace. Export pending edits and reload.",
      );
    if (res.status === 413)
      throw Error("The server rejected the size of this " + path + ".");
    if (res.status === 422)
      throw Error(z.object({ message: name }).parse(await res.json()).message);
    if (!res.ok) throw Error("Studio server returned HTTP " + res.status);
    return res.json() as Promise<unknown>;
  }
  async source(name: string) {
    return file.parse(
      await this.send("sources/" + className.parse(name), "GET"),
    );
  }
  async saveSource(name: string, source: string, revision: string | null) {
    const result = writeResult.parse(
      await this.send("sources/" + className.parse(name), "PUT", {
        source,
        revision,
      }),
    );
    if (!remote) throw Error("Missing server catalog");
    remote[result.type] = { ...result.spec, source: result.name };
    return result;
  }
  async catalog() {
    return definitions.parse(await this.send("catalog", "GET"));
  }
  read() {
    return this.send("workspace", "GET");
  }
  async write(space: unknown, revision?: string) {
    return z
      .strictObject({ revision: z.uuid() })
      .parse(await this.send("workspace", "PUT", space, revision)).revision;
  }
  async enqueue(payload: unknown) {
    return z
      .object({ id: z.uuid(), ids: z.array(z.uuid()) })
      .parse(await this.send("runs", "POST", payload));
  }
  async targets(document: unknown, inputs: unknown) {
    return z
      .array(z.object({ name, exists: z.boolean(), fixed: z.boolean() }))
      .parse(await this.send("results/check", "POST", { document, inputs }));
  }
  async results(before?: number) {
    return z
      .object({ items: z.array(savedResult), next: z.int().nullable() })
      .parse(
        await this.send("results" + (before ? "?before=" + before : ""), "GET"),
      );
  }
  async queue() {
    return z.array(summary).parse(await this.send("runs", "GET"));
  }
  async detail(id: string) {
    return detail.parse(await this.send("runs/" + id, "GET"));
  }
  async command(id: string, action: string, data?: unknown) {
    return summary.parse(
      await this.send("runs/" + id + "/" + action, "POST", data),
    );
  }
  async issue(id: string) {
    return z
      .object({ token: name })
      .parse(await this.send("workflows/" + id + "/key", "POST"));
  }
  async revoke(id: string) {
    await this.send("workflows/" + id + "/key", "DELETE");
  }
}
function studioClient() {
  const base = document.getElementById("root")?.dataset.werft;
  if (!base) throw Error("Missing Studio host");
  return new StudioClient(
    base,
    document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
      ?.content ?? "",
  );
}
const laravel = import.meta.env.MODE === "laravel";
export const server = laravel ? studioClient() : undefined;
export const demo = laravel ? undefined : await import("./poster/index.js");
const remote = await server?.catalog();
export const editor = document
  .getElementById("root")
  ?.hasAttribute("data-source-editor")
  ? server
  : undefined;
export function sourceName(type: string) {
  return remote?.[type]?.source;
}
const nodes = remote ?? demo?.catalog;
if (!nodes) throw Error("Missing Studio host");
export const { catalog, describe, parse } = graphEngine(nodes);
