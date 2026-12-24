import { javascript } from "@codemirror/lang-javascript";
import {
  autocompletion,
  type CompletionContext,
} from "@codemirror/autocomplete";
import { linter } from "@codemirror/lint";
import type { Analysis, Reply, Request } from "./protocol.js";
import Compiler from "./compiler.worker.ts?worker&inline";
import { maxSource } from "./schema.js";
import { message } from "../../shared/message.js";

export class TypeScriptSession {
  private readonly worker = new Compiler();
  private serial = 0;
  private failure?: Error;
  private pending = new Map<
    number,
    {
      resolve: (result: Analysis) => void;
      reject: (e: Error) => void;
      timer: number;
    }
  >();
  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      const job = this.pending.get(data.id);
      if (!job) return;
      clearTimeout(job.timer);
      this.pending.delete(data.id);
      if ("error" in data) job.reject(Error(data.error));
      else job.resolve(data);
    };
    this.worker.onerror = () =>
      this.dispose("Cannot start TypeScript. Reopen the editor.");
  }
  dispose(reason = "Editor closed") {
    this.worker.terminate();
    this.failure = Error(reason);
    for (const job of this.pending.values()) {
      clearTimeout(job.timer);
      job.reject(this.failure);
    }
    this.pending.clear();
  }
  private request(input: Omit<Request, "id">): Promise<Analysis> {
    if (this.failure) return Promise.reject(this.failure);
    if (new TextEncoder().encode(input.source).byteLength > maxSource)
      return Promise.resolve({
        issues: [
          {
            from: 0,
            to: 0,
            message:
              "TypeScript source exceeds 128 KiB. Shorten the file before installing.",
          },
        ],
      });
    const id = ++this.serial;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(
        () =>
          this.dispose(
            "TypeScript exceeded 15 seconds. Export the file and reopen the editor.",
          ),
        15000,
      );
      this.pending.set(id, { resolve, reject, timer });
      this.worker.postMessage({ ...input, id });
    });
  }
  build(source: string) {
    return this.request({ source, build: true });
  }
  extensions() {
    return [
      javascript({ typescript: true }),
      linter(async (view) => {
        try {
          const { issues } = await this.request({
            source: view.state.doc.toString(),
          });
          return issues.map((i) => ({ ...i, severity: "error" as const }));
        } catch (e) {
          return [{ from: 0, to: 0, message: message(e), severity: "error" }];
        }
      }),
      autocompletion({
        override: [
          async (context: CompletionContext) => {
            const token = context.matchBefore(/[\w$]*/);
            if (
              !token ||
              (!context.explicit &&
                token.from === token.to &&
                !context.matchBefore(/\.$/))
            )
              return null;
            try {
              const { completions } = await this.request({
                source: context.state.doc.toString(),
                position: context.pos,
              });
              if (context.aborted || !completions?.length) return null;
              return {
                from: token.from,
                options: completions.map((label) => ({ label })),
                validFor: /^[\w$]*$/,
              };
            } catch (e) {
              if (this.failure) return null;
              throw e;
            }
          },
        ],
      }),
    ];
  }
}
