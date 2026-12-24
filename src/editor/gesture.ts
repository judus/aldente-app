import { useEffect, useRef, type PointerEvent } from "react";

type Gesture = {
  move: (event: globalThis.PointerEvent) => void;
  finish: (commit: boolean) => void;
};

/** Pointer coordinates stay in client pixels until the owning gesture converts them. */
export function useGesture() {
  const cleanup = useRef<((commit: boolean) => void) | null>(null);
  useEffect(() => () => cleanup.current?.(false), []);
  return (event: PointerEvent, gesture: Gesture) => {
    if (event.button !== 0 || cleanup.current) return;
    event.stopPropagation();
    event.preventDefault();
    const pointer = event.pointerId;
    function move(e: globalThis.PointerEvent) {
      if (e.pointerId === pointer) gesture.move(e);
    }
    function up(e: globalThis.PointerEvent) {
      if (e.pointerId === pointer) finish(true);
    }
    function cancel() {
      finish(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") cancel();
    }
    function finish(commit: boolean) {
      cleanup.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", cancel);
      gesture.finish(commit);
    }
    cleanup.current = finish;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    window.addEventListener("blur", cancel);
  };
}
