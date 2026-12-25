import { useState } from "react";
import { createPortal } from "react-dom";
import { Activity } from "lucide-react";
import type { CaptureEntry } from "../host/apiSchemas.js";
import { Modal } from "../shared/Modal.js";

export function RunDetails({
  title,
  entry,
}: {
  title: string;
  entry: CaptureEntry | undefined;
}) {
  const [open, setOpen] = useState(false);
  if (!entry?.details?.length) return null;
  return (
    <>
      <button
        className="inside nodrag run-details-button"
        onClick={() => setOpen(true)}
        aria-label={"Inspect run · " + title}
      >
        <Activity size={14} /> Inspect run
      </button>
      {open &&
        createPortal(
          <Modal title={"Run · " + title} close={() => setOpen(false)}>
            <div className="run-details nodrag nowheel nopan">
              {entry.details.map(({ title, body }) => (
                <details key={title} open={body.length < 512}>
                  <summary>{title}</summary>
                  <pre>{body}</pre>
                </details>
              ))}
            </div>
          </Modal>,
          document.body,
        )}
    </>
  );
}
