import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Scan,
  Maximize2,
  FileText,
} from "lucide-react";
import type { PDFDocumentProxy, getDocument } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?worker&url";
import "./pdf.css";
import { Modal } from "../shared/Modal.js";

import { demo } from "../host/host.js";
const local =
  !import.meta.env.ALDENTE_CONNECTED && demo
    ? await import("./localPdf.js")
    : undefined;
export function PdfReviewButton({ url }: { url: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="review-pdf" onClick={() => setOpen(true)}>
        <FileText /> Open PDF preview
      </button>
      {open && <PdfPreview url={url} closeReview={() => setOpen(false)} />}
    </>
  );
}

export function PdfPreview({
  url,
  bytes,
  closeReview,
}: {
  url: string | undefined;
  bytes?: Uint8Array | undefined;
  closeReview?: () => void;
}) {
  const [inlineExpanded, expand] = useState(false);
  const expanded = !!closeReview || inlineExpanded;
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [issue, setIssue] = useState("");
  const [page, turn] = useState(1);
  const [zoom, scale] = useState(1);
  const view = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setPdf(undefined);
    setIssue("");
    turn(1);
    scale(1);
    if (bytes && local) {
      let active = true;
      const session = local.openLocalPdf(bytes);
      void session.promise.then(
        (doc) => {
          if (active) setPdf(doc);
        },
        (e) => {
          if (active) setIssue("Cannot open PDF. " + String(e));
        },
      );
      return () => {
        active = false;
        void session.destroy();
      };
    }
    if (!url) return;
    const abort = new AbortController();
    let task: ReturnType<typeof getDocument> | undefined;
    async function open(path: string) {
      const [viewer, res] = await Promise.all([
        import("pdfjs-dist"),
        fetch(path, {
          mode: "same-origin",
          redirect: "error",
          cache: "no-store",
          signal: abort.signal,
        }),
      ]);
      if (!res.ok || res.headers.get("Content-Type") !== "application/pdf")
        throw Error("PDF preview unavailable. Check the run and your session.");
      const data = await res.arrayBuffer();
      if (abort.signal.aborted) return;
      viewer.GlobalWorkerOptions.workerSrc = workerUrl;
      task = viewer.getDocument({ data, useWasm: false, stopAtErrors: true });
      const document = await task.promise;
      if (!abort.signal.aborted) setPdf(document);
    }
    void open(url).catch((error) => {
      if (!abort.signal.aborted) setIssue("Cannot open PDF. " + String(error));
    });
    return () => {
      abort.abort();
      void task?.destroy();
    };
  }, [url, bytes]);

  useEffect(() => {
    const box = view.current;
    if (!box || !pdf) return;
    let cancel: (() => void) | undefined;
    let revision = 0;
    let width = 0;
    box.scrollTo(0, 0);
    const resize = new ResizeObserver(([entry]) => {
      const next = Math.floor(entry?.contentRect.width ?? 0);
      if (next <= 0 || next === width) return;
      width = next;
      cancel?.();
      const current = ++revision;
      const target = box;
      target.textContent = "Rendering…";
      async function render(doc: PDFDocumentProxy) {
        const sheet = await doc.getPage(page);
        if (current !== revision) return;
        const size = sheet.getViewport({ scale: 1 });
        const cssWidth = width * zoom;
        const factor = Math.min(
          (cssWidth * Math.max(2, devicePixelRatio)) / size.width,
          8192 / Math.max(size.width, size.height),
          Math.sqrt(12000000 / (size.width * size.height)),
        );
        const viewport = sheet.getViewport({ scale: factor });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.style.width = cssWidth + "px";
        canvas.setAttribute("aria-label", "PDF page " + page);
        const drawing = sheet.render({ canvas, viewport });
        cancel = () => drawing.cancel();
        await drawing.promise;
        if (current === revision) target.replaceChildren(canvas);
      }
      void render(pdf).catch((error) => {
        if (current === revision)
          target.textContent = "Cannot render page. " + String(error);
      });
    });
    resize.observe(box);
    return () => {
      ++revision;
      resize.disconnect();
      cancel?.();
    };
  }, [pdf, page, zoom, expanded]);

  const content = (
    <div className="pdf-preview nowheel nodrag nopan">
      <div className="pdf-toolbar">
        {!expanded && (
          <button
            aria-label="Expand PDF preview"
            title="Expand PDF preview"
            disabled={!pdf}
            onClick={() => expand(true)}
          >
            <Maximize2 />
          </button>
        )}
        <button
          aria-label="Previous PDF page"
          disabled={!pdf || page <= 1}
          onClick={() => turn(page - 1)}
        >
          <ChevronLeft />
        </button>
        <span aria-live="polite">
          {pdf ? page + " / " + pdf.numPages : "—"}
        </span>
        <button
          aria-label="Next PDF page"
          disabled={!pdf || page >= pdf.numPages}
          onClick={() => turn(page + 1)}
        >
          <ChevronRight />
        </button>
        <button
          aria-label="Zoom out PDF"
          disabled={!pdf || zoom <= 1}
          onClick={() => scale(zoom - 0.5)}
        >
          <Minus />
        </button>
        <button
          aria-label="Fit PDF width"
          disabled={!pdf}
          onClick={() => scale(1)}
        >
          <Scan />
        </button>
        <button
          aria-label="Zoom in PDF"
          disabled={!pdf || zoom >= 4}
          onClick={() => scale(zoom + 0.5)}
        >
          <Plus />
        </button>
      </div>
      {pdf ? (
        <div className="pdf-page" tabIndex={0} ref={view} />
      ) : (
        <div className="pdf-empty" role={issue ? "alert" : "status"}>
          {issue ||
            (url || bytes
              ? "Opening PDF…"
              : local
                ? "Run to preview"
                : "Queue to preview")}
        </div>
      )}
    </div>
  );
  if (!expanded) return content;
  const review = (
    <Modal title="Review PDF" close={closeReview ?? (() => expand(false))}>
      {content}
    </Modal>
  );
  // Reserve the inline viewer's space while its contents are in the dialog.
  return closeReview ? (
    review
  ) : (
    <div className="pdf-preview nodrag">{review}</div>
  );
}
