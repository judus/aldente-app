import { useRef } from "react";
import { Download } from "lucide-react";
import { download } from "../shared/download.js";
import { Poster } from "./Poster.js";
import type { Poster as Artwork } from "@aldente-example/poster";

export type Print = { id: string; poster: Artwork };
export function Gallery({
  item,
  index,
  show,
}: {
  item: Print;
  index: number;
  show: (() => void) | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className="artifact" ref={ref}>
      <button
        className="picture"
        disabled={!show}
        onClick={show}
        aria-label="View poster"
      >
        <Poster art={item.poster} />
      </button>
      <button
        onClick={() => {
          const svg = ref.current?.querySelector("svg.poster");
          if (svg)
            download(
              new XMLSerializer().serializeToString(svg),
              "poster-" + index + ".svg",
              "image/svg+xml",
            );
        }}
      >
        <Download size={16} /> Download SVG · {index}
      </button>
    </div>
  );
}
