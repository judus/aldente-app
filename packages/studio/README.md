# Studio frontend and browser demo

This repository contains the Studio browser application. The Laravel build uses the server catalog, workspace and run queue. The browser demo uses the TypeScript runtime, local examples and IndexedDB.

## Reading the source

Start at [main.tsx](src/main.tsx). [The host](src/host/host.ts) chooses a catalog and configures the graph model. [Studio](src/app/Studio.tsx) connects the active workflow, canvas, panels, shortcuts and dialogs.

| To follow                                          | Start here                                                                         |
| -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Browser startup, shell and help                    | [app](src/app)                                                                     |
| Laravel API requests and response validation       | [StudioClient](src/host/StudioClient.ts) and [API schemas](src/host/apiSchemas.ts) |
| Tabs, named workflows and public inputs            | [workflows](src/workflows)                                                         |
| Saving, loading and revision checks                | [storage](src/storage)                                                             |
| Document edits, undo and clipboard                 | [graph](src/graph)                                                                 |
| Pointer actions, layout, menus and selection tools | [canvas](src/canvas)                                                               |
| Node picker, fields, inspector and routing         | [nodes](src/nodes)                                                                 |
| CodeMirror editor and PHP templates                | [source](src/source)                                                               |
| Publishing, version updates and local copies       | [compositions](src/compositions)                                                   |
| Run queue, breakpoints and traces                  | [execution](src/execution)                                                         |
| Output previews, saved files and workflow recovery | [results](src/results)                                                             |
| Configurable shortcuts and preferences             | [settings](src/settings)                                                           |
| Browser integration                                | [BrowserHost](src/host/BrowserHost.ts)                                             |

For example, follow a paste from [shortcut matching](src/settings/useCanvasKeys.ts) through [canvas actions](src/canvas/useCanvasActions.ts) and [selection transforms](src/graph/selection.ts). [useProject](src/graph/useProject.ts) validates the edited document and records history. [useWorkflows](src/workflows/useWorkflows.ts) schedules persistence through [the active storage adapter](src/storage/workflowStorage.ts).

## Development

Use Node 24, npm and Chrome. Run all commands from the repository root.

Run `npm ci` and `npm run check`. The browser application owns its example workflows and end-to-end suite.

## Boundaries

- The npm library supplies editor gestures, fields and optional structural composition operations.
- The graph package owns validation and compilation. The TypeScript runtime executes browser workflows. North Atlantic supplies artwork and CV Review supplies document rendering.
- workflows and useWorkflows manage named documents, tabs and draft transitions. workflowStorage owns the browser database, migration and atomic revision checks.
- compositionLibrary owns snapshots, release history, installation and detachment. CompositionUI supplies the browser, publishing dialog and version inspector.
- document and useProject own graph editing commands, composition navigation and history.
- Canvas adapts the document to cards. Poster and Controls supply consumer content.
- Studio and Panels own rails, dialogs, outputs and menus. useBrowserRuns owns the demo worker lifecycle and useQueue communicates with Laravel. These can be replaced independently of the editor.

## Laravel host

The same Studio shell runs at the configured host route. See the [API contract](../../API.md) and [build instructions](../../README.md).

Run `npm run check:php` after installing the workbench and connected build.

When the Laravel host authorizes source editing, the node library and search dialog expose **New PHP node**. The PHP editor loads CodeMirror on demand. Files stay on the server. The client updates the active catalog after saving and displays syntax diagnostics and file conflicts without closing the editor. The standalone integration test uses a temporary source directory and an isolated account.

In Laravel mode WorkflowInterface edits public bindings in the graph document. The queue hook submits immutable snapshots to the server and observes revisions. RunPanel displays inspections, control actions and run history. The standalone browser test starts its own worker, database and web process.
