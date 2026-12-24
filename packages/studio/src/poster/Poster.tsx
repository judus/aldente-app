import type { Values } from "@maduser/aldente/graph";
import { useId } from "react";
import { schemes, type Poster as Artwork } from "@aldente-example/poster";
export function colors(v: Values) {
  return schemes[v.scheme as keyof typeof schemes];
}
function wave(x: number, row: number, f: number, h: number) {
  return (
    h *
    (Math.sin(x * f * 0.005 + row * 0.08) * 0.55 +
      Math.sin(x * 0.052 + row * 0.18) * 0.26 +
      Math.sin(x * 0.14 + row * 0.15) * 0.1)
  );
}
export function Lines({
  v,
  stroke,
  small = false,
}: {
  v: Values;
  stroke: string;
  small?: boolean;
}) {
  const gap = Number(v.spacing);
  return (
    <g fill="none" stroke={stroke} strokeWidth={small ? 1.15 : 1.05}>
      {Array.from({ length: Math.ceil((small ? 95 : 180) / gap) }, (_, r) => (
        <polyline
          key={r}
          opacity={1 - (r * gap) / (small ? 220 : 260)}
          points={Array.from({ length: 121 }, (_, i) => {
            const x = i * 3;
            const y =
              (small ? 19 : 229) +
              r * gap +
              wave(
                x,
                r,
                Number(v.frequency),
                Number(v.height) * (small ? 0.62 : 1),
              );
            return x + "," + y.toFixed(1);
          }).join(" ")}
        />
      ))}
    </g>
  );
}
export function Poster({ art }: { art: Artwork }) {
  const id = useId().replaceAll(":", "");
  const [dark, mid, sun, bright] = art.palette
    ? colors(art.palette)
    : ["#18222e", "#344052", "#8996ac", "#b2c7da"];
  const t = art.text;
  const left = t?.align === "Left",
    right = t?.align === "Right";
  return (
    <svg
      className="poster"
      viewBox="0 0 360 360"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Poster artwork"
    >
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={dark} />
          <stop offset="1" stopColor={mid} />
        </linearGradient>
      </defs>
      <rect width="360" height="360" fill={"url(#" + id + ")"} />
      {art.palette?.sun && <circle cx="278" cy="197" r="44" fill={sun} />}
      {t && (
        <g
          fill="#fff9e8"
          textAnchor={left ? "start" : right ? "end" : "middle"}
          transform={"translate(" + (left ? 24 : right ? 336 : 180) + " 0)"}
        >
          <text
            y="38"
            fontFamily="monospace"
            fontSize="13"
            letterSpacing=".7"
            xmlSpace="preserve"
          >
            {String(t.series).toUpperCase()}
          </text>
          {String(t.title)
            .split("\n")
            .map((line, i) => (
              <text
                key={i}
                fontFamily={
                  t.face === "Sans"
                    ? "sans-serif"
                    : t.face === "Mono"
                      ? "monospace"
                      : "serif"
                }
                fontSize={Number(t.size)}
                y={58 + Number(t.size) * (1 + i * 1.1)}
              >
                {t.caps ? line.toUpperCase() : line}
              </text>
            ))}
        </g>
      )}
      {art.waves && <Lines v={art.waves} stroke={bright} />}
    </svg>
  );
}
