import { translateCable, type Point, type Cable } from "../compositions.js";
export function moveCable(
  cable: Cable,
  positions: Map<string, Point>,
  cards: Map<string, { position: Point }>,
) {
  if (!cable.waypoints) return cable;
  function shift(id: string) {
    const start = cards.get(id)?.position,
      end = positions.get(id);
    return start && end
      ? { x: end.x - start.x, y: end.y - start.y }
      : undefined;
  }
  const a = shift(cable.from.node),
    b = shift(cable.to.node);
  return a && b && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6
    ? translateCable(cable, a)
    : cable;
}
