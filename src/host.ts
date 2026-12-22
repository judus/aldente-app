import { z } from "zod";
import {
  graphEngine,
  catalog as posters,
  type Project,
} from "@werft/poster-engine";

const name = z.string().min(1);
const socket = z.strictObject({
  id: name,
  label: name,
  signal: z.enum(["int", "bool", "string"]),
});
const field = { key: name, label: name };
const spec = z.strictObject({
  title: name,
  category: name,
  inputs: z.array(socket),
  outputs: z.array(socket),
  controls: z.array(
    z.discriminatedUnion("kind", [
      z.strictObject({
        ...field,
        kind: z.literal("integer"),
        initial: z.int(),
        min: z.int(),
        max: z.int(),
      }),
      z.strictObject({
        ...field,
        kind: z.literal("text"),
        initial: z.string().max(120),
      }),
      z.strictObject({
        ...field,
        kind: z.literal("toggle"),
        initial: z.boolean(),
      }),
    ]),
  ),
});
const definitions = z.record(
  z.string().regex(/^[a-z][a-z0-9_]{0,55}_v[1-9][0-9]{0,5}$/),
  spec,
);
const results = z
  .array(
    z.strictObject({
      id: name,
      title: name,
      value: z.union([z.string(), z.boolean(), z.int()]),
    }),
  )
  .max(500);
export type ScalarResult = z.infer<typeof results>[number];

export class StudioClient {
  constructor(
    private base: string,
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
  async run(doc: Project) {
    return results.parse(await this.send("runs", "POST", doc));
  }
}
const base = document.getElementById("root")?.dataset.werft;
export const server =
  base === undefined
    ? undefined
    : new StudioClient(
        base,
        document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
          ?.content ?? "",
      );
export const { catalog, describe, values, parse } = graphEngine(
  server ? await server.catalog() : posters,
);
