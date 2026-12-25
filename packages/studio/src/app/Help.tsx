import {
  type Bindings,
  actions,
  commands,
  keys,
  formatKey,
} from "../settings/shortcuts.js";
import { Box } from "lucide-react";
import { server, catalog } from "../host/host.js";
export function Help({ shortcuts }: { shortcuts: Bindings }) {
  return (
    <>
      <h3>
        <Box size={18} /> Canvas shortcuts
      </h3>
      <p>
        Drag the grid to pan. Shift-drag to add nodes inside a rectangle or
        Shift-click individual nodes to toggle them. Select all includes nodes,
        frames and notes in the current graph. Click empty space to clear the
        selection. Drag a node outside controls and sockets to move it. Alt-drag
        a node or selection to duplicate it. Escape cancels the copy. Copies
        keep incoming cables and connections within the selection. Choose
        Arrange selection to align nodes or distribute three or more with equal
        gaps.
      </p>
      <p>
        Drag a selected node’s edges or lower-right grip to resize. Double-click
        the grip to reset. Use Grid and guides, the magnet and Cable style
        beside zoom. Choose grid or guide snapping. The magnet turns snapping on
        or off across workflows.
      </p>
      <p>
        Choose Node appearance to rename an instance or tint a selection. Frame
        selection keeps members together. Double-click a frame header to edit
        membership. Removing the frame keeps its nodes.
      </p>
      <p>
        Add note and Camera bookmarks sit beside zoom. Bookmarks last for the
        open tab. Auto arrange previews a layout before you apply it. Frames,
        their members and notes stay put.
      </p>
      {server && (
        <p>
          Enable Trace execution before Queue. Pick a loop iteration in the
          queue and hover cables to inspect values. Previews may contain
          sensitive data and expire after 15 minutes. You can rearrange the
          graph while inspecting a trace. Changing values or connections hides
          it.
        </p>
      )}
      <p>
        Double-click a cable to add a waypoint. Drag it to reroute the cable.
        Double-click the point to remove it.
      </p>
      <p>
        Toggle the right inspector from the top bar or double-click a node
        header. The left panel stays open.
      </p>
      <p>
        Drag between sockets or click two ends. Right-click an input to unplug.
        Release a cable on the grid to add a compatible node. Press Escape to
        cancel.
      </p>
      <p>
        In node search use ↑ and ↓ to choose and Enter to add. Double-click the
        grid to search at that spot. Right-click a selection to compose it.
        Double-click a local composition header to edit its definition.
      </p>
      <h3>Missing implementations</h3>
      <p>
        Workflow files include compositions and node settings. Install custom
        nodes separately. A red outline marks a missing implementation or a
        composition that uses one. You can edit, save and export the workflow.
        Double-click a missing node to inspect its stored values. Install the
        missing types and reload Studio or remove them from the workflow before
        running it.
      </p>
      {server && catalog.for_each_v1 && (
        <p>
          Feed For Each a collection or JSON array. Place the body below the
          loop. Wire Send to your processing nodes and connect their output back
          to Return. Results collects one value per active return. Leave Return
          open for side effects only. Flatten removes one level from nested
          collections. Continue skips the current item and Break stops the loop.
          Right-click For Each to collapse the loop into a reusable composition.
        </p>
      )}
      <p>
        Right-click a local composition and choose Save to composition library.
        Insert a linked version from the library in any workflow. Click its
        version to update, roll back or make an independent local copy.
      </p>
      <p>
        Use the inspector inside a composition to expose controls. Change their
        values on an instance to override defaults.
      </p>
      {!server && (
        <>
          <h3>Custom TypeScript nodes</h3>
          <p>
            Open Node library and choose New TypeScript node or import a .ts
            file with the upload button. Review imported code before installing
            it. Running a node gives its code access to this site’s browser
            storage.
          </p>
          <p>
            Press Ctrl + Space for suggestions. Save source, add the node, then
            connect a string output to Output Text and press Run. Right-click a
            node to edit or export its source. Workflow JSON contains only a
            reference to it.
          </p>
        </>
      )}
      <h3>Cut or copy between workflows</h3>
      <p>
        Cut or copy a selection, switch workflow tabs and paste at the pointer.
        Cutting a frame includes its members. Undo the cut in the source tab to
        restore the original connections. Internal cables and nested
        compositions travel together. Incoming cables reconnect only in the
        original graph. The Studio clipboard clears on reload.
      </p>
      <h3>Keyboard shortcuts</h3>
      <p>Change keys in Settings → Shortcuts.</p>
      <dl className="shortcut-guide">
        {actions.map((id) => {
          const bound = keys(shortcuts, id);
          return bound.length ? (
            <div key={id}>
              <dt>{commands[id].title}</dt>
              <dd>{bound.map(formatKey).join(" or ")}</dd>
            </div>
          ) : null;
        })}
      </dl>
      {server ? (
        <>
          <p>
            Use Workflow interface to name controls, open inputs and outputs.
            Queue uses a snapshot of this tab. External calls use the last save.
          </p>
          <p>
            Click a node’s pause icon to stop after execution. Right-click for a
            breakpoint before execution. Use Run queue to inspect values, step
            or continue. Cancellation takes effect between nodes and keeps
            earlier writes. At a PDF review pause, choose Open PDF preview in
            the queue. Closing the preview leaves the workflow paused.
          </p>
          <p>
            Connect Preview text for an inline result, Output text for the
            output list, or Save text to write a file. An unused socket alone
            publishes nothing.
          </p>
        </>
      ) : (
        <p>
          Use Examples to open a fresh workflow. In Sea to Sand, connect Send to
          your per-item logic and return one result to For Each. Run executes a
          snapshot in a browser worker. Use Print preview or Output text to
          collect results. In CV Review, run the graph, inspect the PDF, then
          choose Continue to prepare the downloads or Cancel to discard the run.
          Workflow JSON includes the YAML you imported.
        </p>
      )}
    </>
  );
}
