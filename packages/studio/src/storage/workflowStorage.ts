import { server } from "../host/host.js";
import type { Workspace } from "../workflows/workflows.js";
import { ServerStorage } from "./serverStorage.js";
import { openBrowserStorage } from "./browserStorage.js";

export interface WorkflowStorage {
  readonly current: Workspace;
  readonly persisted: boolean;
  write(next: Workspace): Promise<void>;
}

export function openStorage(blocked: () => void): Promise<WorkflowStorage> {
  return server ? ServerStorage.open(server) : openBrowserStorage(blocked);
}
