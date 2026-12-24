# Poster engine

This private workspace provides the example catalog, execution and output decoding. The graph module owns document validation and compilation. Run `npm start` at the repository root to start both the example and its runner.

The service listens on 127.0.0.1 at port 8010 by default. Override with PORT. It has no authentication, job store, external code loading or worker pool. Keep it on loopback. Use an appropriately protected proxy for remote access.

## Source map

[server.ts](src/server.ts) handles the HTTP boundary. [index.ts](src/index.ts) compiles and evaluates the poster workflow and validates results using [catalog.ts](src/catalog.ts). The production Studio API and worker are in the `maduser/aldente` Composer package.

## Contract

POST /runs accepts application/json. Send the demo's exported workflow directly. For example, a blank page with a text layer can be rendered with this body.

```json
{
  "format": 1,
  "definitions": [],
  "root": {
    "nodes": [
      {
        "id": "a",
        "type": "text",
        "position": { "x": 0, "y": 0 },
        "values": { "title": "Estuary" }
      },
      {
        "id": "b",
        "type": "print",
        "position": { "x": 350, "y": 0 },
        "values": {}
      }
    ],
    "cables": [
      {
        "from": { "node": "a", "port": "text" },
        "to": { "node": "b", "port": "text" }
      }
    ]
  }
}
```

The response is an array of print records with an expanded node ID and a poster containing the resolved text, waves and palette values for connected sources. The browser draws and exports SVG. Empty inputs deliberately omit that layer. See [schema](../../packages/graph/src/schema.ts), [node definitions](src/catalog.ts) and [HTTP tests](test/run.test.mjs).

Format 1 contains shared composition definitions referenced by type ID. Parameters map to internal controls and public sockets map to internal endpoints. Omitted overrides inherit current definition defaults. Each expansion gets an instance-qualified ID. Cycles, incompatible connections, duplicate input assignments, dangling references and overrides outside the declared domain are invalid. Limits include 256 KiB per request, 64 definitions and 500 nodes counted through expansion including instances. Rejected requests return an error object with HTTP 400, 413 or 415. The service is stateless.
