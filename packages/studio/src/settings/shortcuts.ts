import { useState } from "react";
import { z } from "zod";

function action(group: string, title: string, ...keys: string[]) {
  return { group, title, keys };
}

export const commands = {
  search: action("Canvas", "Search nodes", "Space", "Mod+K"),
  fit: action("Canvas", "Fit selection or scene", "F"),
  snap: action("Canvas", "Toggle snapping"),
  grid: action("Canvas", "Show or hide grid"),
  guides: action("Canvas", "Show or hide guides"),
  inspector: action("Canvas", "Toggle inspector"),
  undo: action("Editing", "Undo", "Mod+Z"),
  redo: action("Editing", "Redo", "Mod+Shift+Z"),
  selectAll: action("Editing", "Select all", "Mod+A"),
  cut: action("Editing", "Cut selection", "Mod+X"),
  copy: action("Editing", "Copy selection", "Mod+C"),
  paste: action("Editing", "Paste selection", "Mod+V"),
  duplicate: action("Editing", "Duplicate selection", "Mod+D"),
  compose: action("Editing", "Create composition", "Mod+G"),
  remove: action("Editing", "Remove selection", "Delete", "Backspace"),
  save: action("Workflows", "Save", "Mod+S"),
  saveAs: action("Workflows", "Save As", "Mod+Shift+S"),
  newWorkflow: action("Workflows", "New workflow"),
};
export type Action = keyof typeof commands;
export const actions = Object.keys(commands) as Action[];
export type Bindings = Partial<Record<Action, string[]>>;
const storageKey = "aldente.shortcuts";
const combo =
  /^(?:Mod\+)?(?:Alt\+)?(?:Shift\+)?(?:[\x21-\x60\x7b-\x7e]|Space|Backspace|Delete|Insert|Home|End|PageUp|PageDown|F(?:[1-9]|1\d|2[0-4]))$/;
const reserved = new Set([
  "Mod+T",
  "Mod+N",
  "Mod+W",
  "Mod+Shift+T",
  "Mod+Shift+N",
  "Mod+Shift+W",
  "Mod+L",
  "Mod+R",
  "Mod+Shift+R",
  "Mod+Q",
  "Alt+F4",
  "F5",
  "F11",
  "F12",
]);
const valid = z.partialRecord(
  z.enum(actions),
  z
    .array(
      z
        .string()
        .regex(combo)
        .refine((k) => !reserved.has(k)),
    )
    .max(2),
);
export function keys(map: Bindings, id: Action) {
  return map[id] ?? commands[id].keys;
}
export function binding(map: Bindings, key: string) {
  return actions.find((id) => keys(map, id).includes(key));
}
export function formatKey(key: string) {
  return key.replace(
    /^Mod\+/,
    /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘+" : "Ctrl+",
  );
}
export function hint(map: Bindings, id: Action, title: string) {
  const shortcuts = keys(map, id).map(formatKey);
  return shortcuts.length ? title + " · " + shortcuts.join(" or ") : title;
}
export function combination(e: KeyboardEvent) {
  if (
    e.isComposing ||
    e.getModifierState("AltGraph") ||
    (e.ctrlKey && e.metaKey)
  )
    return;
  const key =
    e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  const result =
    (e.ctrlKey || e.metaKey ? "Mod+" : "") +
    (e.altKey ? "Alt+" : "") +
    (e.shiftKey ? "Shift+" : "") +
    key;
  return combo.test(result) && !reserved.has(result) ? result : undefined;
}

function validate(raw: unknown) {
  const map = valid.parse(raw);
  const seen = new Map<string, Action>();
  for (const id of actions)
    for (const k of keys(map, id)) {
      const owner = seen.get(k);
      if (owner)
        throw Error(
          formatKey(k) +
            " is already assigned to " +
            commands[owner].title +
            ".",
        );
      seen.set(k, id);
    }
  return map;
}
function load(): { map: Bindings; warning: string } {
  try {
    const raw = localStorage.getItem(storageKey);
    return { map: raw === null ? {} : validate(JSON.parse(raw)), warning: "" };
  } catch {
    return {
      map: {},
      warning:
        "Saved shortcuts could not be read. Defaults are active. Open Settings to restore them.",
    };
  }
}

export function useShortcuts() {
  const [state, set] = useState(load);
  function update(next: Bindings) {
    const map = validate(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(map));
    } catch {
      throw Error(
        "Could not save shortcuts in this browser. Check site storage permissions.",
      );
    }
    set({ map, warning: "" });
  }
  return { ...state, update };
}
