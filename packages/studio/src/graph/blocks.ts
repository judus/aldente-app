import type { Block } from "@werft/graph-model";
import type { Point } from "@werft/graph-web/compositions";
export const uid = () => crypto.randomUUID();
export function block(
  type: string,
  position: Point,
  id: string = uid(),
): Block {
  return { id, type, position, values: {} };
}
