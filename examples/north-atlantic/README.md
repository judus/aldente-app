# Browser demo runtime

This private example provides the node catalog and execution for the browser build of Studio. Run npm start in the repository root. Use npm run build:core followed by npm run build:example for the static release.

The graph package validates imports and expands compositions. The canvas uses execute for a live SVG preview. The Run action passes a snapshot to a dedicated worker that validates it, evaluates the graph and returns poster and text results. There is no HTTP runner.

[Catalog](src/catalog.ts) defines the artwork nodes. [Data nodes](src/data.ts) demonstrate text, arithmetic, conditions and typed collection processing. The shared runtime evaluates active nodes in dependency order. Select chooses between two active values. If / Else activates one branch. JSON decode accepts an array of up to 500 strings. Every run has limits on steps, intermediate data and duration.
