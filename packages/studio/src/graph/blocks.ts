import type { Block } from "@maduser/aldente/graph";
import type { Point } from "@maduser/aldente/compositions";
export const uid = () => crypto.randomUUID();
export function block(
  type: string,
  position: Point,
  id: string = uid(),
): Block {
  return { id, type, position, values: {} };
}
