# Werft Graph Model

This package owns the workflow document format, control and socket types, composition expansion, connection rules and validation for TypeScript consumers. It imports the structural transforms from `@werft/graph-web/compositions`. It has no built-in nodes, rendering or execution backend.

Build the sibling `library` first. Run `npm ci` and `npm run check` here with Node 24, or use `npm run setup` from the sibling `demo` to prepare the entire workspace.

Create one `graphEngine(catalog)` per host. Call `parse(raw)` on untrusted workflow data. For a parsed document, `describe(doc)` provides node specs and compatible connections, `values(doc, block)` resolves defaults and overrides, and `compile(doc)` validates and expands composition instances into a flat scene. Construct a fresh description when the document or catalog changes.

Use `describe(doc).instance(scene, block)` for placed nodes. It resolves per-instance ports and generic types through nested compositions. Reserve `spec(type)` for catalog defaults. Instance settings are `onError: true`, optional `asType` and ordered `routes` rows with stable IDs. Bind cables to the IDs so edits to labels and display order retain the connections. Workflow bindings cannot publish the runtime error socket. The execution host owns branch selection, skip behavior and error delivery.
