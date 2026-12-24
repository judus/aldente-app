import type { Print } from "../poster/Gallery.js";
import { download } from "../shared/download.js";
import { demo } from "../host/host.js";
import type { ScalarResult } from "../host/apiSchemas.js";
import type { Effect } from "@maduser/aldente/runtime";
export type Result = ScalarResult | Print | Extract<Effect, { kind: "file" }>;
export function Output({
  item,
  index,
  show,
}: {
  item: Result;
  index: number;
  show?: () => void;
}) {
  if ("data" in item) {
    const file = item.path.split("/").at(-1) ?? item.path;
    const sidecar = item.sidecar;
    return (
      <article className="release">
        <strong>{item.path}</strong>
        <p>Ready to download · {Math.ceil(item.data.size / 1024)} KiB</p>
        <button onClick={() => download(item.data, file, item.data.type)}>
          Download {file.split(".").at(-1)?.toUpperCase()}
        </button>
        {sidecar && (
          <button
            onClick={() =>
              download(
                sidecar,
                file.replace(/\.[^.]+$/, ".aldente.json"),
                "application/json",
              )
            }
          >
            Download workflow JSON
          </button>
        )}
      </article>
    );
  }
  if ("value" in item)
    return (
      <article className="release">
        <strong>
          {item.title} · {index}
        </strong>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {String(item.value)}
        </pre>
        <button
          onClick={() =>
            download(
              String(item.value),
              "result-" + index + ".txt",
              "text/plain",
            )
          }
        >
          Download text
        </button>
      </article>
    );
  if (!demo) throw Error("Unexpected output type");
  return <demo.Gallery item={item} index={index} show={show} />;
}
