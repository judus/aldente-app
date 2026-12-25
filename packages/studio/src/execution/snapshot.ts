import type { Project, Scene } from "@maduser/aldente-app/graph";

// Keep execution order, signal types and routing. Presentation belongs to the
// current canvas and can change while a worker holds the original document.
function executionScene(scene: Scene) {
  return {
    nodes: scene.nodes.map(({ id, type, values, asType, routes, onError }) => ({
      id,
      type,
      values,
      asType,
      onError,
      routes: routes?.map(({ id, value }) => ({ id, value })),
    })),
    cables: scene.cables.map(({ from, to }) => ({ from, to })),
  };
}

export function executionSnapshot(doc: Project): string {
  return JSON.stringify({
    format: doc.format,
    interface: doc.interface,
    root: executionScene(doc.root),
    definitions: doc.definitions.map(
      ({ id, name, inputs, outputs, parameters, graph }) => ({
        id,
        name, // Repeat Until and agent tools can resolve a composition by name.
        inputs,
        outputs,
        parameters,
        graph: executionScene(graph),
      }),
    ),
  });
}
