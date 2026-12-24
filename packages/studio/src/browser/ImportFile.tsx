import { useState } from "react";
import type { SetField } from "../nodes/Controls.js";
import { PngImage } from "@maduser/aldente/runtime";

export function ImportFile({
  set,
  connected,
  kind,
  loaded,
}: {
  set: SetField;
  connected: boolean;
  kind: "YAML" | "PNG";
  loaded: boolean;
}) {
  const [issue, report] = useState("");
  const png = kind === "PNG",
    limit = png ? 48 : 64;
  return (
    <div className="demo-file nodrag">
      <label>
        Import {kind}
        <input
          type="file"
          aria-label={"Import " + kind}
          accept={png ? "image/png" : ".yaml,.yml"}
          disabled={connected}
          onChange={async (e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (!file) return;
            try {
              if (file.size > limit * 1024)
                throw Error("Choose a file up to " + limit + " KiB.");
              const bytes = new Uint8Array(await file.arrayBuffer());
              if (png)
                set(
                  "base64",
                  btoa(String.fromCharCode(...new PngImage(bytes).bytes)),
                );
              else
                set(
                  "yaml",
                  new TextDecoder("utf-8", { fatal: true }).decode(bytes),
                );
              report("");
            } catch (e) {
              report(String(e));
            }
          }}
        />
      </label>
      <small>
        {issue ||
          (connected
            ? "Using the connected input."
            : loaded
              ? "Stored in this browser and included in exported workflow JSON."
              : "Up to " + limit + " KiB · stored in workflow JSON.")}
      </small>
    </div>
  );
}
