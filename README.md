# Werft Graph Web · North Atlantic

This is a consumer of the sibling library. Keep the three Git checkouts next to each other as library, backend and demo. Requirements are Node 24, npm and Chrome. Tests can also use Playwright Chromium with PW_CHANNEL=chromium after installing that browser.

## Start

From this directory on a fresh checkout run the following commands.

```sh
npm run setup
npm run check
npm start
```

Open http://127.0.0.1:3410. Stop with Ctrl+C. Setup installs all three lockfiles and builds the two dependencies. Check runs all three quality gates, including isolated Chrome tests on ports 3411, 3412 and 8011. No external API or paid service is involved. The demo bundle is in dist.

Start runs a local Vite server and the proof runner on 127.0.0.1:8010. Set WERFT_RUNNER to a trusted HTTP(S) origin to use a separate runner. The browser always posts to /runs on its own origin. In deployment, serve dist as static content and proxy that route to the service. Use HTTPS outside localhost. The local servers are development tools. Rebuild the library or engine after changing their TypeScript.

## Find and connect nodes

Press Space on the canvas or Ctrl / ⌘ K to search the full catalog. Double-click the grid to place a node at that point. Drag a cable from either end to empty space to see compatible sockets. Choose with the arrow keys and Enter, or click a result. Escape dismisses the picker. A choice creates and connects a node in one undo step. Dragging from an occupied input replaces its source only after selection. Exposed internal inputs are reserved for their enclosing composition.

## Try a composition

1. Shift-click the Palette and Wave field headers. Choose Compose and name the new definition Background.
2. Double-click its header to enter the shared graph. Double-click Palette and expose Scheme in the inspector.
3. Return through the North Atlantic breadcrumb. Change Scheme on the instance. Add another Background from the library. Its default still comes from the shared definition.
4. Add another Print preview. Connect its sockets by dragging or clicking either end. Right-click an instance to expand it back into its constituent nodes.
5. Run submits the entire root workflow. Open any output to enlarge it or download a standalone SVG. The live on-canvas preview also works offline once loaded.

Workflow JSON contains both the root and reusable definitions. Opening a composition edits its shared definition, with default controls and no enclosing input values. Changes affect all instances unless overridden. Disconnect public ports and clear overrides before removing referenced endpoints. The inspector toggles which properties and sockets are public. Use the guide for gestures and shortcuts.

The last document is stored locally in this browser profile. Undo and output history are session-only. Export a JSON file before switching devices or origins. Imported workflows are validated before replacing the current scene. This demo is single-user with one active editing tab.

## Boundaries

- The npm library supplies editor gestures, fields and optional structural composition operations.
- The poster engine owns node types, validation, compilation and execution.
- document and useProject own editing commands, persistence, navigation and history.
- Canvas adapts the document to cards. Poster and Controls supply consumer content.
- Studio and Panels own rails, dialogs, outputs and menus. useRuns communicates with the detached endpoint. These can be replaced independently of the editor.
