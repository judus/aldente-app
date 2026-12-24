import type { Print } from "../poster/Gallery.js";
import { download } from "../shared/download.js";
import { demo } from "../host/host.js";
import type { ScalarResult } from "../host/apiSchemas.js";
export type Result = ScalarResult | Print;
export function Output({
  item,
  index,
  show,
}: {
  item: Result;
  index: number;
  show?: () => void;
}) {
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
