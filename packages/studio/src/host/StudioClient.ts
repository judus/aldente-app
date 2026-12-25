import { z } from "zod";
import {
  className,
  definitions,
  detail,
  file,
  name,
  savedResult,
  summary,
  writeResult,
} from "./apiSchemas.js";
export class SourceError extends Error {
  constructor(
    message: string,
    readonly line?: number,
  ) {
    super(message);
  }
}
export class StudioClient {
  readonly language = "PHP";
  readonly extension = "php";
  readonly catalog: z.infer<typeof definitions> = {};
  private constructor(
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
  static async connect(base: string, token: string) {
    const client = new StudioClient(base, token);
    const catalog = definitions.parse(await client.send("catalog", "GET"));
    Object.assign(client.catalog, catalog);
    return client;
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
    if (revision) headers.set("X-Aldente-Revision", revision);
    if (body !== undefined) headers.set("Content-Type", "application/json");
    const res = await fetch(this.base + "/" + path, {
      method,
      headers,
      mode: "same-origin",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (
      res.ok &&
      path === "catalog" &&
      res.headers.get("X-Aldente-Api") !== "1"
    )
      throw Error("This version of AlDente Studio requires Studio API v1.");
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
    this.catalog[result.type] = { ...result.spec, source: result.name };
    return result;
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
  pdfPreviewUrl(run: string, preview: string) {
    return this.base + "/runs/" + run + "/previews/" + preview;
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
