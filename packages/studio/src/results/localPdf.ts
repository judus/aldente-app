import Worker from "pdfjs-dist/build/pdf.worker.min.mjs?worker&inline";
import { getDocument, PDFWorker } from "pdfjs-dist";
export function openLocalPdf(bytes: Uint8Array) {
  const port = new Worker();
  const worker = PDFWorker.create({ port });
  const task = getDocument({
    data: bytes.slice(),
    worker,
    useWasm: false,
    stopAtErrors: true,
  });
  return {
    promise: task.promise,
    async destroy() {
      try {
        await task.destroy();
      } finally {
        worker.destroy();
        port.terminate();
      }
    },
  };
}
