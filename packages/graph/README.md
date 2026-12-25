# AlDente Graph Model

This package owns the workflow document format, control and socket types, composition expansion, connection rules and validation for TypeScript consumers. It imports the structural transforms from `@maduser/aldente-app/compositions`. It has no built-in nodes, rendering or execution backend.

Build and test from the repository root with `npm ci` and `npm run check`.

Create one `graphEngine(catalog)` per host. Call `parse(raw)` on untrusted workflow data. For a parsed document, `describe(doc)` provides node specs and compatible connections, `describe(doc).values(block)` resolves defaults and overrides, and `compile(doc)` validates and expands composition instances into a flat scene. Construct a fresh description when the document or catalog changes.

Use `graphEngine(catalog, "editing")` for editable documents with unavailable implementations. `missingNodes(catalog, doc)` reports the missing type IDs and all affected compositions. A placeholder derives sockets from the instance’s cables and bindings. The stored document stays unchanged. Both modes require all implementations for `compile(doc)`.

Use `describe(doc).instance(scene, block)` for placed nodes. It resolves per-instance ports and generic types through nested compositions. Reserve `spec(type)` for catalog defaults. Instance settings are `onError: true`, optional `asType` and ordered `routes` rows with stable IDs. Bind cables to the IDs so edits to labels and display order retain the connections. Workflow bindings cannot publish the runtime error socket. The execution host owns branch selection, skip behavior and error delivery.

## Source map

[Public exports](src/index.ts) lead to [graphEngine](src/engine.ts), which binds a host catalog to parsing, inspection and compilation. [Schema](src/schema.ts) defines the stored shape. [Validation](src/validation.ts) checks graph constraints using the same [description](src/describe.ts) and [instance specialization](src/instance.ts) as the editor. [Document operations](src/document.ts) cover lookup, binding and instantiation.
