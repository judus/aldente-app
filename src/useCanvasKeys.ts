import { useLayoutEffect } from "react";
import {
  binding,
  combination,
  type Action,
  type Bindings,
} from "./shortcuts.js";

export function useCanvasKeys(
  map: Bindings,
  commands: Record<Action, (() => void) | undefined>,
  escape: () => void,
) {
  useLayoutEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector("dialog[open]")
      )
        return;
      if (e.key === "Escape") {
        escape();
        return;
      }
      const key = combination(e);
      if (!key) return;
      const id = binding(map, key);
      if (!id) return;
      if (e.target instanceof Element) {
        if (
          e.target.closest("input,textarea,select,[contenteditable=true]") &&
          !(
            (id === "save" || id === "saveAs") &&
            (key === "Mod+S" || key === "Mod+Shift+S")
          )
        )
          return;
        if (e.key === " " && e.target.closest("button,a,summary")) return;
      }
      if (
        (id === "copy" || id === "cut") &&
        window.getSelection()?.isCollapsed === false
      )
        return;
      const command = commands[id];
      if (!command) return;
      e.preventDefault();
      if (!e.repeat || id === "undo" || id === "redo") command();
    }
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  });
}
