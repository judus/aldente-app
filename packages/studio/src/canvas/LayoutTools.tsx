import { hint, type Bindings } from "../settings/shortcuts.js";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Grid2X2,
  Rows2,
  Rows3,
  Rows4,
  Magnet,
  ChevronDown,
  Check,
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
} from "lucide-react";
import {
  defaultLayout,
  nodeDensities,
  type LayoutOptions,
  type Arrangement,
} from "@maduser/aldente-app/editor";
import { z } from "zod";
import "./layout.css";

const preferences = z.strictObject({
  density: z.enum(nodeDensities).default(defaultLayout.density),
  grid: z.boolean(),
  snap: z.boolean(),
  snapTarget: z.enum(["grid", "guides"]).default(defaultLayout.snapTarget),
  guides: z.boolean(),
  spacing: z.union([
    z.literal(8),
    z.literal(10),
    z.literal(16),
    z.literal(20),
    z.literal(24),
    z.literal(32),
    z.literal(40),
  ]),
  cables: z.enum(["bezier", "straight", "step", "smoothstep"]),
});
const storageKey = "aldente.canvas";
function load() {
  try {
    const raw = localStorage.getItem(storageKey);
    return {
      layout: raw === null ? defaultLayout : preferences.parse(JSON.parse(raw)),
      warning: "",
    };
  } catch {
    return {
      layout: defaultLayout,
      warning: "Canvas preferences could not be read. Using defaults.",
    };
  }
}
export function useLayoutPreferences() {
  const [state, set] = useState(load);
  function update(changes: Partial<LayoutOptions>) {
    const layout = { ...state.layout, ...changes };
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(preferences.parse(layout)),
      );
      set({ layout, warning: "" });
    } catch {
      set({
        layout,
        warning: "Canvas preferences could not be saved on this device.",
      });
    }
  }
  return { ...state, update };
}

export function Flyout({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  const [open, set] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (e.target instanceof Node && !ref.current?.contains(e.target))
        set(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        set(false);
        ref.current?.querySelector("button")?.focus();
      }
    }
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("focusin", outside);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("focusin", outside);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div className="layout-tool" ref={ref}>
      <button
        aria-expanded={open}
        title={title}
        aria-label={title}
        onClick={() => set(!open)}
      >
        {icon}
        <ChevronDown />
      </button>
      {open && (
        <div className="layout-options">{children(() => set(false))}</div>
      )}
    </div>
  );
}
const densities = {
  comfortable: { label: "Comfortable", icon: Rows2 },
  compact: { label: "Compact", icon: Rows3 },
  dense: { label: "Dense", icon: Rows4 },
} satisfies Record<
  LayoutOptions["density"],
  { label: string; icon: typeof Rows2 }
>;

const styles = [
  ["bezier", "Bézier", "M2 16 C20 16 12 4 30 4"],
  ["straight", "Straight", "M2 16 L30 4"],
  ["step", "Orthogonal", "M2 16 H16 V4 H30"],
  [
    "smoothstep",
    "Rounded orthogonal",
    "M2 16 H11 Q16 16 16 11 V9 Q16 4 21 4 H30",
  ],
] as const;
function CableIcon({ style }: { style: LayoutOptions["cables"] }) {
  return (
    <svg className="cable-icon" viewBox="0 0 32 20" aria-hidden="true">
      <path
        d={styles.find((s) => s[0] === style)?.[2]}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      />
      <circle cx="2" cy="16" r="2" fill="currentColor" />
      <circle cx="30" cy="4" r="2" fill="currentColor" />
    </svg>
  );
}
export type LayoutPreferences = ReturnType<typeof useLayoutPreferences>;
export function GridSettings({
  layout,
  update,
}: Pick<LayoutPreferences, "layout" | "update">) {
  return (
    <>
      <label>
        <input
          type="checkbox"
          checked={layout.grid}
          onChange={() => update({ grid: !layout.grid })}
        />
        Show grid
      </label>
      <label>
        Grid spacing
        <select
          value={layout.spacing}
          onChange={(e) => update({ spacing: Number(e.target.value) })}
        >
          {preferences.shape.spacing.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.value} px
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={layout.guides}
          onChange={() => update({ guides: !layout.guides })}
        />
        Alignment guides
      </label>
      <label>
        Snap target
        <select
          value={layout.snapTarget}
          onChange={(e) =>
            update({
              snapTarget: preferences.shape.snapTarget.parse(e.target.value),
            })
          }
        >
          <option value="grid">Grid</option>
          <option value="guides">Guides</option>
        </select>
      </label>
    </>
  );
}

export function DisplaySettings({ layout, update }: LayoutPreferences) {
  return (
    <>
      <label>
        Node density
        <select
          value={layout.density}
          onChange={(e) =>
            update({ density: preferences.shape.density.parse(e.target.value) })
          }
        >
          {nodeDensities.map((id) => (
            <option key={id} value={id}>
              {densities[id].label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Cable style
        <select
          value={layout.cables}
          onChange={(e) =>
            update({ cables: preferences.shape.cables.parse(e.target.value) })
          }
        >
          {styles.map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
export function LayoutTools({
  layout,
  update,
  warning,
  shortcuts,
}: LayoutPreferences & { shortcuts: Bindings }) {
  const DensityIcon = densities[layout.density].icon;
  return (
    <>
      <Flyout title="Grid and guides" icon={<Grid2X2 />}>
        {() => <GridSettings layout={layout} update={update} />}
      </Flyout>
      <button
        title={hint(shortcuts, "snap", "Snap to " + layout.snapTarget)}
        aria-label={"Snap to " + layout.snapTarget}
        aria-pressed={layout.snap}
        onClick={() => update({ snap: !layout.snap })}
      >
        <Magnet />
      </button>
      <Flyout title="Cable style" icon={<CableIcon style={layout.cables} />}>
        {(close) => (
          <>
            {styles.map(([style, label]) => (
              <button
                key={style}
                aria-pressed={layout.cables === style}
                onClick={() => {
                  update({ cables: style });
                  close();
                }}
              >
                <CableIcon style={style} />
                {label}
                {layout.cables === style && <Check />}
              </button>
            ))}
            <small>
              Double-click a cable to add a waypoint. Drag to move it or
              double-click to remove it.
            </small>
          </>
        )}
      </Flyout>
      <Flyout title="Node density" icon={<DensityIcon />}>
        {(close) => (
          <>
            {nodeDensities.map((density) => {
              const { label, icon: Icon } = densities[density];
              return (
                <button
                  key={density}
                  aria-pressed={layout.density === density}
                  onClick={() => {
                    update({ density });
                    close();
                  }}
                >
                  <Icon />
                  {label}
                  {layout.density === density && <Check />}
                </button>
              );
            })}
          </>
        )}
      </Flyout>
      {warning && <small role="alert">{warning}</small>}
    </>
  );
}
const actions = [
  ["left", "Align left", AlignHorizontalJustifyStart],
  ["center", "Align centers horizontally", AlignHorizontalJustifyCenter],
  ["right", "Align right", AlignHorizontalJustifyEnd],
  ["top", "Align top", AlignVerticalJustifyStart],
  ["middle", "Align centers vertically", AlignVerticalJustifyCenter],
  ["bottom", "Align bottom", AlignVerticalJustifyEnd],
  ["horizontal", "Distribute horizontally", AlignHorizontalDistributeCenter],
  ["vertical", "Distribute vertically", AlignVerticalDistributeCenter],
] as const;
export function ArrangeTools({
  count,
  arrange,
}: {
  count: number;
  arrange: (action: Arrangement) => void;
}) {
  return (
    <Flyout title="Arrange selection" icon={<AlignHorizontalJustifyStart />}>
      {(close) => (
        <>
          {actions.map(([action, label, Icon]) => (
            <button
              key={action}
              disabled={
                count < 3 && (action === "horizontal" || action === "vertical")
              }
              onClick={() => {
                arrange(action);
                close();
              }}
            >
              <Icon />
              {label}
            </button>
          ))}
        </>
      )}
    </Flyout>
  );
}
