# Werft Graph Web

A controlled React 19 graph editor with a DOM face for each node. The application owns documents, domain rules, history, storage and execution. No network requests or application shell are built in.

## Source map

[The public exports](src/index.ts) lead to the [editor contract](src/editor/contracts.ts) and [React Flow surface](src/editor/editor.tsx). [Node faces, controls and resize handles](src/nodes) and [cables](src/cables) render the graph. [Layout](src/layout) computes alignment, guides and automatic placement. [Composition transforms](src/compositions.ts) have their own DOM-free package entry for graph model consumers.

## Consume

Use Node 24 and npm. Run `npm ci` and `npm run check` in this directory. Browser tests use installed Chrome by default. To use Playwright Chromium, install it and set `PW_CHANNEL=chromium`. Run `npm pack` for a local tarball to install in an application with React and React DOM 19. This package is private.

Import `@werft/graph-web/style.css` once and give the editor a parent with nonzero height. The CSS entry imports React Flow's base styles. The demo uses sibling file dependencies with React deduplicated in Vite. For an external consumer use the tarball.

```tsx
import { Editor, type Card, type Cable } from "@werft/graph-web";
import "@werft/graph-web/style.css";

const cards: Card[] = [
  {
    id: "source",
    title: "Source",
    position: { x: 0, y: 0 },
    width: 240,
    inputs: [],
    outputs: [{ id: "signal", label: "Out", color: "#51dfcd" }],
    body: <meter min={0} max={10} value={6} />,
  },
  {
    id: "sink",
    title: "Sink",
    position: { x: 360, y: 0 },
    width: 220,
    inputs: [{ id: "data", label: "In", color: "#51dfcd" }],
    outputs: [],
    body: null,
  },
];
const cables: Cable[] = [
  {
    from: { node: "source", port: "signal" },
    to: { node: "sink", port: "data" },
  },
];
```

Supply `cards`, `cables`, `selection`, `onSelect`, `onMove`, `onConnect` and `onDisconnect` to Editor. See [the standalone face test](test/fixture.tsx) and the sibling demo's Canvas for complete consumers.

- Use stable nonempty node IDs within the scene and stable port IDs per node and direction. A port label, color or position never defines compatibility. Supply valid endpoints and no duplicate cables. Outputs may fan out.
- Header drag proposes absolute document coordinates as one map when the move ends. Shift selects groups. A double-click on the header emits `onOpen`. Double-clicking the pane emits `onAdd` in graph coordinates. `onMenu` uses client coordinates.
- Supply `onDuplicate(ids, offset)` to enable Alt-drag. The editor previews the dragged cards and commits a single graph-space offset on drop. The consumer owns ID allocation, cables and selection. Escape or losing window focus cancels the preview.
- On an empty canvas drop, `onCableDrop` reports the original endpoint, its direction, the screen point for a popup and the graph position for insertion. A cancelled drag or a drop on a node produces no such request. The consumer owns candidate filtering and can combine insertion and connection in one edit.
- Wire from either end or click two sockets. Escape cancels. Right-click an input to request unplugging. `hint` dims incompatible targets. Validate proposals against your document before updating it. Rejection leaves existing cables untouched.
- Change the editor's React key when changing documents. Capture `onView` and restore it via `initialView` for each graph. Without one the editor fits the initial content. An empty scene keeps its camera when the first items are placed. `api` exposes fit, zoom and screen-to-graph conversion. Set `cull` for visible elements only. Keep durable widget state outside node bodies.
- `Field` provides toggle, integer, menu, cycle, line and text controls. Use React keys independent of socket IDs. Integers support label dragging. Arbitrary JSX can occupy the body. Set `portsBelow` to change the order or `custom` with height and local drag rectangle for an entirely consumer-rendered face. For a custom face place each port with `at` in local coordinates. Reserve the drag area for the header.
- To place an input beside a control, render `<InputSlot id="data" />` inside a relatively positioned, full-width body row. Use the existing card input ID. The slot moves that input out of the socket list and centers it in the left gutter. Closing an enclosing details group or collapsing the card returns it to the list. The host owns the control and its connected state. Exact custom coordinates take precedence.
- Supply `bottomPorts` on a standard card to order sockets along its lower edge. For example, `["send", "index", "count", "return"]` places three outputs followed by an input. Each ID must name one unique socket. Inputs still accept connections and right-click disconnects them. Leave exact coordinates to custom faces.
- Theme with inherited CSS variables including `--wg-face`, `--wg-header`, `--wg-edge`, `--wg-grid`, `--wg-background`, `--wg-accent`, `--wg-text`, `--wg-control`, `--wg-font` and `--wg-radius`.

## Layout contracts

Pass a `layout` based on `defaultLayout` for independent grid visibility, spacing, snapping, alignment guides, cable style and node density. Set `density` to `comfortable`, `compact` (default) or `dense`. The editor remeasures sockets without changing zoom, stored sizes or custom face coordinates. Custom controls can use `--wg-field-height`, `--wg-field-padding` and `--wg-field-gap` with comfortable defaults of `32px`, `4px 10px` and `6px` respectively. Styles are `bezier`, `straight`, `step` and `smoothstep`. The editor keeps drag previews local. Save the changes from each callback together in one history entry.

- Supply `onResize(id, position, size)` for standard cards. Store the position and optional `size` on the instance. An absent size resets to `width` and natural height. Supply `minimum` for a custom width or height floor. The body may grow taller to fit its controls. Custom fixed-coordinate faces keep their own geometry.
- Supply `onWaypoints(cable, points)` to edit ordered graph coordinates. Omit `waypoints` when the array is empty. In `onMove`, run `moveCable(cable, positions, cardsById)` against the original positions before applying the move. This translates internal waypoints when both endpoints move by the same amount.
- Call `api.arrange(action)` on a measured selection for left, center, right, top, middle or bottom alignment and horizontal or vertical distribution. The result goes through `onMove`. Use `snap` to enable snapping across the editor. Set `snapTarget` to `grid` for placement, moves, resizing and waypoints or `guides` for alignment during node moves. The `guides` flag controls line visibility independently.

## Optional composition operations

The `@werft/graph-web/compositions` subpath is pure TypeScript with no React or DOM dependency. `extract` returns the induced inner graph, transformed outer graph, public input and output bindings and updated enclosing bindings. `expand` inlines one occurrence with fresh IDs and returns endpoint remappers. These operations share unchanged values. Treat input data as immutable. Apply instance parameters, validate recursion and commit atomically in the consumer. See [round trip tests](test/compositions.test.mjs).

### Pointer tools

Cards accept drags from non-interactive surfaces. Mark interactive body regions with `nodrag`, including custom controls. A custom face keeps its explicit drag rectangle. Left-drag the canvas to pan. Shift-drag adds intersecting cards to the selection. Shift-click toggles a card. Call `api.fitSelection()` to frame selected cards or the whole scene.
