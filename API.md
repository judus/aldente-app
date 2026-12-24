# Studio API v1

The browser loads an authorized, same-origin host under a configurable path. All URLs below are relative to `data-aldente`. The [client](packages/studio/src/host/StudioClient.ts) implements the requests and [response schemas](packages/studio/src/host/apiSchemas.ts) validate the wire data. The graph module validates documents against the supplied catalog. Runtime objects stay on the server.

1. GET `catalog` returns a map of stable type IDs to node schemas with `X-Aldente-Api: 1`. The client rejects an incompatible host before reading or writing workflows.
2. GET `workspace` returns a revision and workspace, both null for a new account. PUT `workspace` sends the complete workspace and the last `X-Aldente-Revision` after creation. A stale revision returns 409. See the [workspace codec](packages/studio/src/storage/workspaceCodec.ts).
3. POST `runs` queues a workflow snapshot. GET `runs` lists summaries. Read individual runs and send controls using the client methods. Run IDs and workflow IDs are distinct. The [run panel](packages/studio/src/execution/RunPanel.tsx) renders inspection and control states.
4. Saved files and previews use server-owned references. Only save nodes persist files. Recovered workflows use `.aldente.json` or embedded PNG metadata. See [results](packages/studio/src/results).
5. The optional PHP source editor and workflow key controls are opt-in host features. The [integration scenarios](packages/studio/test/laravel) exercise authorization, validation, source revisions, outputs, branching and loops.

The client requests JSON, sends the CSRF token in `X-CSRF-TOKEN`, rejects redirects and handles 401 and 419 as session expiry. Validation errors return 422. Remote workflow keys and MCP credentials are separate from browser authentication.
