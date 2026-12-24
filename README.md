# Studio frontend and North Atlantic demo

This repository contains the Studio browser application. The Laravel build uses the server catalog, workspace and run queue. The North Atlantic build uses the poster catalog and IndexedDB.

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
| PHP source editor and templates                    | [source](src/source)                                                               |
| Publishing, version updates and local copies       | [compositions](src/compositions)                                                   |
| Run queue, breakpoints and traces                  | [execution](src/execution)                                                         |
| Output previews, saved files and workflow recovery | [results](src/results)                                                             |
| Configurable shortcuts and preferences             | [settings](src/settings)                                                           |
| North Atlantic sample and renderer                 | [poster](src/poster)                                                               |

For example, follow a paste from [shortcut matching](src/settings/useCanvasKeys.ts) through [canvas actions](src/canvas/useCanvasActions.ts) and [selection transforms](src/graph/selection.ts). [useProject](src/graph/useProject.ts) validates the edited document and records history. [useWorkflows](src/workflows/useWorkflows.ts) schedules persistence through [the active storage adapter](src/storage/workflowStorage.ts).

## Development

Keep the four Git checkouts next to each other as library, graph-model, backend and demo. Requirements are Node 24, npm and Chrome. Tests can also use Playwright Chromium with PW_CHANNEL=chromium after installing that browser.

## Tests

The [browser suites](test) cover workflows, composition versions, clipboard operations, canvas layout, settings and Studio interactions. [laravel.test.mjs](laravel.test.mjs) drives one isolated host through ordered [integration scenarios](test/laravel). They share the workspace and worker so the second browser profile can verify data written by the first.

## Start

From this directory on a fresh checkout run the following commands.

```sh
npm run setup
npm run check
npm start
```

Open http://127.0.0.1:3410. Stop with Ctrl+C. Setup installs all four lockfiles and builds the three dependencies. Check runs all four quality gates, including isolated Chrome tests on ports 3411, 3412 and 8011. No external API or paid service is involved. The demo bundle is in dist.

Start runs a local Vite server and the proof runner on 127.0.0.1:8010. Set WERFT_RUNNER to a trusted HTTP(S) origin to use a separate runner. The browser always posts to /runs on its own origin. In deployment, serve dist as static content and proxy that route to the service. Use HTTPS outside localhost. The local servers are development tools. Rebuild the library or engine after changing their TypeScript.

## Studio build

In a Laravel Studio host with Scratch SQLite enabled, import [Select-SQLite.json](examples/Select-SQLite.json) and queue it. Compare checks each name against `Sea`. Select returns `Sand` for the matching row and passes the other name through. The output is `["North","Sand"]`.

Both entry points use `@werft/graph-model` for workflow parsing, composition expansion and graph rules. The browser demo loads the North Atlantic catalog and renderer from `src/poster`. `npm run build:laravel` selects the Laravel host, requires its server catalog and checks the output chunks for poster dependencies. Run `npm run check:laravel` against the sibling standalone app for the isolated integration test.

## PDF review in Studio

Connect a PDF renderer to Preview PDF, then connect that output to Save PDF. Queue the workflow and use the arrows and zoom controls inside the preview. Wait for review is on by default. Continue runs the next node with the same PDF. Cancel stops the run. Edit and Queue again to produce a different preview.

## Routing inspection

Import [Trace-SQLite.json](examples/Trace-SQLite.json) with Scratch (SQLite) enabled. Turn on **Trace execution** beside the exception selector, then **Queue**. Select the first iteration to see Use South run and Use Sand skip. On the second iteration they swap. Hover a cable for its value, open Execution trace for connected inputs and outputs, and check the combined output `["South","Sand"]`.

Tracing starts off. The owner can see sensitive previews in the queue for 15 minutes from each pause or finish. Canvas overlays require an unchanged snapshot queued in this page session (up to 40 recent run IDs). After editing, undo to restore the matching graph or queue a new run. The iteration selector affects inspection, while published outputs and saved files belong to the whole run.

## Settings

Open **Settings** at the bottom of the left rail. **Shortcuts** lets you search for an action or key, replace a binding by pressing new keys, add an alternate or clear either binding. Escape cancels recording. A conflict names the action to clear or reassign first. Restore one action with its reset button or confirm **Reset all** for all shortcuts. Toggle snapping starts unassigned. The Guide lists active bindings. Shortcuts mentioned below are defaults.

Bindings and canvas preferences are local to this browser and apply across workflow tabs. They do not travel with workflow JSON. Modal dialogs, native text editing, Escape and mouse gestures retain their own controls. Some system and browser shortcuts cannot be captured.

**Canvas** shares snapping, grid, guides, cable style and density with the toolbar. No modifier key temporarily disables snapping.

## Canvas layout

Drag the canvas to pan. Shift-drag to box-select, or Shift-click to toggle individual nodes. Ctrl+A (⌘A on Mac) selects all nodes, frames and notes in the current graph, including items outside the viewport. Click empty space to clear the selection. Drag a card by the header or empty space on its body. F fits the selection or scene. Space opens search.

**Alt-drag** a node or any member of a selection to place a copy. Hold Alt when starting the drag. The preview follows snapping. Drop to select the copies, or press Escape to cancel. Like Duplicate, it keeps incoming cables, copies internal connections and leaves outgoing cables on the originals. One undo removes the entire copy.

**Cut, copy and paste** with Ctrl+X, Ctrl+C and Ctrl+V (⌘ on Mac), or right-click a selection and choose Cut or Copy, then right-click the canvas and choose Paste here. Switch workflow tabs before pasting to transfer nodes, frames, notes and nested compositions. The group is centered at the pointer or in the viewport when the pointer is outside the canvas. Cutting a frame also cuts its members. Cut and paste are separate undoable edits in their respective tabs. Internal cables travel with the group. Only the original scene can reconnect incoming cables. The clipboard lives in this Studio page, separate from the system clipboard, and clears on reload.

**Node appearance** sets an instance title or tints the selection. Reset restores the catalog defaults. **Frame selection** creates a group you can drag by its header. Double-click it to edit membership. Removing the frame keeps its nodes. **Add note** creates a plain text annotation. Titles, tints, frames and notes travel with workflow JSON. **Camera bookmarks** stay in the current workflow tab, per scene.

**Auto arrange** previews the scene, selection, upstream or downstream nodes. Choose direction and gap, then apply in one undoable edit or cancel. Frames, their members, notes and nodes outside the scope stay in place. Compositions stay closed. Existing manual cable waypoints are preserved.

Select a node and drag an edge or the lower-right handle. Double-click the handle to restore automatic sizing. Double-click a cable to insert a draggable waypoint. Double-click the point to remove it. Sizes and waypoints are undoable and travel with workflow exports and compositions.

Use the controls beside zoom to show the grid, set spacing, enable snapping and choose a cable style. Choose **Node density** beside Cable style. Compact is the default. Comfortable adds space and Dense fits more rows on screen. Density leaves canvas zoom, workflow data and inspector spacing alone. Double-click a resize handle to let a manually sized node fit its content again. The browser remembers these preferences. Guides match edges, centers and opposing socket heights while dragging. The magnet turns snapping on or off for every workflow. Choose Grid or Guides in Grid and guides. Grid also snaps placement, resizing and waypoints. Guides snap nodes to one another while moving. Guide visibility is independent. Shift-select two or more nodes and use Arrange selection to align them. With three or more, distribute by equal horizontal or vertical gaps. If there is too little room, the selection extends toward the right or bottom to prevent overlap.

The top-right inspector button opens a separate right panel. The inspector follows selection while the left library, queue or workflow browser remains available.

## Workflows

Open **Workflows** from the left rail or use **+** beside the tabs. The browser lists saved workflows and open drafts. Search by name, sort by most recent save or alphabetically, and star frequent workflows to keep them at the top. Double-click a tab to rename it. Use the pencil and trash controls to manage closed workflows too.

- **Save** (Ctrl / ⌘ S) commits the current draft. A new or imported workflow prompts for its name on first save. Names are unique ignoring case.
- **Save As** (Ctrl / ⌘ Shift S) saves a separate copy in a new tab. The original and its draft stay open.
- An amber dot marks changes since the last explicit save. Closing a changed tab offers Save, Discard or Cancel. Reset scene replaces the active graph with the example and can be undone.
- **Export JSON** downloads the current graph including composition definitions, even with unsaved edits. Import validates the file and opens a separate draft. Names come from the filename.

Workflows, draft recovery and open tabs live in IndexedDB for this browser profile and origin. Wait for the footer to report a local save before leaving. Clearing site data can remove the collection. Use JSON exports for backups and transfers. The first startup imports the previous single workflow once. Undo history, selection, composition navigation, camera and run outputs are isolated per open tab and last for the editing session.

Use one browser window for editing. If a second window changes the stored workspace, the stale window refuses to overwrite it. Export pending edits from the stale window, reload and import those files. The execution service never stores browser workflows.

## Find and connect nodes

In Studio, connectable controls have a socket beside their field. A cable supplies the value while the dimmed field shows the stored local setting. Right-click the socket to unplug and edit that setting again. Collapsing a node or a group moves those sockets to the main socket list.

Press Space on the canvas or Ctrl / ⌘ K to search the full catalog. Double-click the grid to place a node at that point. Drag a cable from either end to empty space to see compatible sockets. Choose with the arrow keys and Enter, or click a result. Escape dismisses the picker. A choice creates and connects a node in one undo step. Dragging from an occupied input replaces its source only after selection. Exposed internal inputs are reserved for their enclosing composition.

## Try a composition

1. Shift-click the Palette and Wave field headers. Choose Compose and name the new definition Background.
2. Double-click its header to enter the shared graph. Double-click Palette and expose Scheme in the inspector.
3. Return through the North Atlantic breadcrumb. Change Scheme on the instance. Add another Background from the library. Its default still comes from the shared definition.
4. Add another Print preview. Connect its sockets by dragging or clicking either end. Right-click an instance to expand it back into its constituent nodes.
5. Run submits the entire root workflow. Open any output to enlarge it or download a standalone SVG. The live on-canvas preview also works offline once loaded.

Workflow JSON contains both the root and reusable definitions. Opening a local composition edits its workflow definition, with default controls and no enclosing input values. Changes affect all instances unless overridden. Disconnect public ports and clear overrides before removing referenced endpoints. The inspector toggles which properties and sockets are public. Use the guide for gestures and shortcuts.

## Reuse compositions across workflows

1. Right-click a local composition and choose **Save to composition library**. Set the name, category and description. **Publish v1** snapshots the current definition, its defaults and all nested definitions. Instance overrides stay on the instance. The authoring workflow stays editable.
2. In another workflow, open **Composition library** on the left rail. Search by name, category or description. Choose a version and click **Add linked** or drag it onto the canvas. Node search and compatible cable drops offer the latest release.
3. Edit the source and publish again. Check **Publish as** to select the existing composition for v2 or a new name for a separate series. Publishing adds an immutable version, independently of workflow saves and undo. Removing the source workflow leaves its releases intact.
4. Linked instances keep their chosen version. Click the version on a node to update or roll back that instance. A change that invalidates any wire, public binding or override is rejected. You can undo a successful version switch.
5. **Make local** creates an editable copy of the selected instance's definition and every nested dependency in this workflow. Other links keep their versions. As with any local definition, editing a node inside it affects all uses of that enclosing definition.

The library lives in this browser profile on this origin. Workflow JSON includes the pinned definitions needed to edit and run the graph elsewhere. It does not export the entire library or its history. With an empty library, use **Make local** to edit a bundled instance and publish it as a new series.

## Boundaries

- The npm library supplies editor gestures, fields and optional structural composition operations.
- The poster engine owns node types, validation, compilation and execution.
- workflows and useWorkflows manage named documents, tabs and draft transitions. workflowStorage owns the browser database, migration and atomic revision checks.
- compositionLibrary owns snapshots, release history, installation and detachment. CompositionUI supplies the browser, publishing dialog and version inspector.
- document and useProject own graph editing commands, composition navigation and history.
- Canvas adapts the document to cards. Poster and Controls supply consumer content.
- Studio and Panels own rails, dialogs, outputs and menus. useRuns communicates with the detached endpoint. These can be replaced independently of the editor.

## Laravel host

The same Studio shell runs at the configured Laravel route. Run `npm run build:laravel` to build its versioned assets into the sibling graph-laravel package. The Laravel page supplies the API base and a CSRF token. The client obtains the node catalog before opening the account workspace and uses the server for saves and runs. The poster demo keeps its own catalog and IndexedDB database. No automatic transfer occurs between the two.

Use `npm run check:laravel` for the standalone browser integration test after installing standalone's dependencies. The aggregate check is `composer check` in standalone.

When the Laravel host authorizes source editing, the node library and search dialog expose **New PHP node**. The PHP editor loads CodeMirror on demand. Files stay on the server. The client updates the active catalog after saving and displays syntax diagnostics and file conflicts without closing the editor. The standalone integration test uses a temporary source directory and an isolated account.

In Laravel mode WorkflowInterface edits public bindings in the graph document. The queue hook submits immutable snapshots to the server and observes revisions. RunPanel displays inspections, control actions and run history. The standalone browser test starts its own worker, database and web process.
