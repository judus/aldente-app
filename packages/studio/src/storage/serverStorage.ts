import { z } from "zod";
import {
  restoreLibrary,
  encodeRelease,
} from "../compositions/compositionLibrary.js";
import type { StudioClient } from "../host/StudioClient.js";
import { blank, type Workspace } from "../workflows/workflows.js";
import { restore, encode } from "./workspaceCodec.js";

const response = z.union([
  z.strictObject({ revision: z.null(), workspace: z.null() }),
  z.strictObject({
    revision: z.uuid(),
    workspace: z.strictObject({
      active: z.uuid(),
      open: z.array(z.uuid()),
      files: z.array(z.unknown()),
      releases: z.array(z.unknown()),
    }),
  }),
]);

export class ServerStorage {
  private constructor(
    private client: StudioClient,
    public current: Workspace,
    private revision?: string,
  ) {}
  get persisted() {
    return this.revision !== undefined;
  }
  static async open(client: StudioClient) {
    const data = response.parse(await client.read());
    if (!data.workspace) {
      const file = blank([]);
      return new ServerStorage(client, {
        active: file.id,
        open: [file.id],
        files: [file],
        releases: [],
      });
    }
    const { active, open, files, releases } = data.workspace;
    const { workspace } = restore(
      { active, open, revision: data.revision },
      files,
    );
    return new ServerStorage(
      client,
      { ...workspace, releases: restoreLibrary(releases) },
      data.revision,
    );
  }
  async write(next: Workspace) {
    const { active, open, files, releases } = next;
    this.revision = await this.client.write(
      {
        active,
        open,
        files: files.map(encode),
        releases: releases.map(encodeRelease),
      },
      this.revision,
    );
    this.current = next;
  }
}
