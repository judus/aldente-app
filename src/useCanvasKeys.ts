import { useLayoutEffect } from "react";
import type { Session } from "./useProject.js";
export function useCanvasKeys({
  disabled,
  close,
  save,
  session,
  searchNodes,
  fit,
  copy,
  groupNodes,
  removeNodes,
  hasSelection,
  canCompose,
}: {
  disabled: boolean;
  close: () => void;
  save: (as: boolean) => void;
  session: Session;
  searchNodes: () => void;
  fit: () => void;
  copy: () => void;
  groupNodes: () => void;
  removeNodes: () => void;
  hasSelection: boolean;
  canCompose: boolean;
}) {
  useLayoutEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (disabled || document.querySelector("dialog[open]")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        close();
        save(e.shiftKey);
        return;
      }
      if (e.key === "Escape") {
        close();
        session.report("");
        return;
      }
      if (
        e.target instanceof Element &&
        e.target.closest("input,textarea,select,[contenteditable=true]")
      )
        return;

      const mod = e.ctrlKey || e.metaKey;
      if (
        (mod && e.key.toLowerCase() === "k") ||
        (!mod &&
          !e.altKey &&
          e.code === "Space" &&
          !(e.target instanceof Element && e.target.closest("button,a")))
      ) {
        e.preventDefault();
        if (!e.repeat) searchNodes();
        return;
      }
      switch (e.key.toLowerCase()) {
        case "f":
          if (!mod && !e.altKey) fit();
          break;
        case "z":
          if (mod) {
            e.preventDefault();
            close();
            session.history(e.shiftKey);
          }
          break;

        case "d":
          if (mod && hasSelection) {
            e.preventDefault();
            copy();
          }
          break;
        case "g":
          if (mod && canCompose) {
            e.preventDefault();
            groupNodes();
          }
          break;
        case "delete":
        case "backspace":
          if (hasSelection) {
            e.preventDefault();
            removeNodes();
          }
          break;
      }
    }
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  });
}
