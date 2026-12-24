import { useReactFlow } from "@xyflow/react";
import { useGesture } from "../editor/gesture.js";
import type { Point } from "../compositions.js";
import {
  gridStep,
  resizeAxis,
  type LayoutOptions,
  type Size,
} from "../layout/layout.js";
import type { Card } from "../editor/contracts.js";

export type Resize = { id: string; position: Point; size: Size };
type Props = {
  card: Card;
  options: LayoutOptions;
  preview: (resize: Resize | undefined) => void;
  save: (id: string, position: Point, size?: Size) => void;
};

export function Grips({ card, options, preview, save }: Props) {
  const gesture = useGesture();
  const flow = useReactFlow();
  return (
    <>
      {(["right", "bottom", "left", "top", "corner"] as const).map((side) => (
        <div
          key={side}
          className={"aldente-grip nodrag nopan " + side}
          title="Drag to resize · Double-click to reset"
          onDoubleClick={(event) => {
            event.stopPropagation();
            if (card.size) save(card.id, card.position);
          }}
          onPointerDown={(event) => {
            const face = event.currentTarget.parentElement;
            if (!face) return;
            const zoom = flow.getZoom();
            const rect = face.getBoundingClientRect();
            const width = rect.width / zoom,
              height = rect.height / zoom;
            const { x, y } = card.position;
            const horizontal = side !== "top" && side !== "bottom",
              vertical = side !== "right" && side !== "left";
            let next: Resize | undefined;
            const minWidth = card.minimum?.width ?? 200;
            // Measure the unexpanded controls only once per vertical gesture.
            const saved = face.style.minHeight;
            face.style.minHeight = "";
            const minHeight = Math.max(
              card.minimum?.height ?? 1,
              face.getBoundingClientRect().height / zoom,
            );
            face.style.minHeight = saved;
            gesture(event, {
              move(e) {
                const dx = (e.clientX - event.clientX) / zoom,
                  dy = (e.clientY - event.clientY) / zoom;
                if (!next && Math.abs(dx) + Math.abs(dy) < 2) return;
                const step = gridStep(options);
                const across = horizontal
                  ? resizeAxis(x, width, dx, side === "left", minWidth, step)
                  : undefined;
                const down = vertical
                  ? resizeAxis(y, height, dy, side === "top", minHeight, step)
                  : undefined;
                const size: Size = { width: across?.extent ?? width };
                const h = down?.extent ?? card.size?.height;
                if (h !== undefined) size.height = h;
                next = {
                  id: card.id,
                  position: { x: across?.origin ?? x, y: down?.origin ?? y },
                  size,
                };
                preview(next);
              },
              finish(commit) {
                preview(undefined);
                if (commit && next) save(card.id, next.position, next.size);
              },
            });
          }}
        />
      ))}
    </>
  );
}
