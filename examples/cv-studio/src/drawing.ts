import {
  PDFDocument,
  PDFName,
  PDFHexString,
  rgb,
  type PDFPage,
  type PDFFont,
} from "pdf-lib";
import type { PageSetup, Palette, Typography } from "./index.js";
export const W = 595.2756,
  H = 841.8898;
function color(hex: string) {
  const v = parseInt(hex.slice(1), 16);
  return rgb((v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
}
export function outline(doc: PDFDocument, titles: string[]) {
  const ctx = doc.context,
    root = ctx.nextRef(),
    refs = titles.map(() => ctx.nextRef());
  ctx.assign(
    root,
    ctx.obj({
      Type: "Outlines",
      First: refs[0],
      Last: refs.at(-1),
      Count: refs.length,
    }),
  );
  doc.catalog.set(PDFName.of("Outlines"), root);
  refs.forEach((ref, i) =>
    ctx.assign(
      ref,
      ctx.obj({
        Title: PDFHexString.fromText(titles[i] ?? ""),
        Parent: root,
        Prev: refs[i - 1],
        Next: refs[i + 1],
        Dest: [doc.getPage(i).ref, "Fit"],
      }),
    ),
  );
}
type Fonts = Record<"R" | "B" | "I", PDFFont>;
export function drawing(
  page: PDFPage,
  num: number,
  fonts: Fonts,
  p: Palette,
  t: Typography,
  l: PageSetup,
) {
  const { width: w, height: h } = page.getSize(),
    z = Math.min(w / W, h / H) * (1 - (2 * l.inset) / H),
    dx = (w - W * z) / 2,
    dy = (h - H * z) / 2;
  const L = l.margin,
    E = W - L,
    A = E - L;
  const boxes: { x: number; y: number; right: number; top: number }[] = [];
  const size = (s: number) => (s < 12 ? s * t.scale : s);
  function width(str: string, s = 10, f: keyof Fonts = "R") {
    return fonts[f].widthOfTextAtSize(str, size(s));
  }
  function txt(
    x: number,
    y: number,
    str: string,
    s = 10,
    f: keyof Fonts = "R",
    ink = p.ink,
    url?: string,
    right = false,
  ) {
    if (!str) return;
    const len = width(str, s, f);
    s = size(s);
    if (right) x -= len;
    if (
      x < L - 1 ||
      x + len > E + 1 ||
      (y > 790 && y !== 818) ||
      boxes.some(
        (b) =>
          x < b.right + 2 && x + len > b.x - 2 && y - s < b.y && y + 1 > b.top,
      )
    )
      throw Error(
        "Page " +
          num +
          " · text overlaps or overflows near “" +
          str.slice(0, 38) +
          "”. Reduce text size, margins or content.",
      );
    boxes.push({ x, y: y + 1, right: x + len, top: y - s });
    const X = dx + x * z,
      Y = dy + (H - y) * z;
    page.drawText(str, {
      x: X,
      y: Y,
      size: s * z,
      font: fonts[f],
      color: color(ink),
    });
    if (url && l.links) {
      const ctx = page.doc.context;
      const ref = ctx.register(
        ctx.obj({
          Type: "Annot",
          Subtype: "Link",
          Rect: [X, Y - 3 * z, X + len * z, Y + s * z],
          Border: [0, 0, 0],
          A: { S: "URI", URI: PDFHexString.fromText(url) },
        }),
      );
      page.node.addAnnot(ref);
    }
  }
  function rule(y: number, x = L) {
    if (l.rules && x < E)
      page.drawLine({
        start: { x: dx + x * z, y: dy + (H - y) * z },
        end: { x: dx + E * z, y: dy + (H - y) * z },
        thickness: l.weight * z,
        color: color(p.line),
      });
  }
  function section(y: number, title: string) {
    const label = t.caps ? title.toUpperCase() : title;
    txt(L, y, label, 10, "B", p.accent);
    rule(y - 3, L + width(label, 10, "B") + 12);
  }
  function wrap(text: string, s: number, max = A) {
    const lines: string[] = [];
    let current = "";
    for (const word of text.trim().split(/\s+/)) {
      const next = current ? current + " " + word : word;
      if (current && width(next, s) > max) {
        lines.push(current);
        current = word;
      } else current = next;
    }
    if (current) lines.push(current);
    return lines;
  }
  function para(y: number, text: string, s = 10, lead = 14, x = L) {
    for (const line of wrap(text, s, E - x)) {
      txt(x, y, line, s);
      y += lead;
    }
    return y;
  }
  page.drawRectangle({
    x: 0,
    y: 0,
    width: w,
    height: h,
    color: color(p.paper),
  });
  return { L, E, A, txt, rule, section, wrap, para, width };
}
