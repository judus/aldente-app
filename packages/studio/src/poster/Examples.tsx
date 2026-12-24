import { cvReview } from "@aldente-example/cv-studio";
import yaml from "@aldente-example/cv-studio/assets/mira.yaml?raw";
import { useState } from "react";
import {
  BookOpen,
  FileText,
  ChevronRight,
  GalleryHorizontalEnd,
  PanelsTopLeft,
  Repeat2,
  Split,
} from "lucide-react";
import { Modal } from "../shared/Modal.js";
import { initial, printShop, tides } from "./sample.js";
import type { Manager } from "../workflows/useWorkflows.js";

const examples = [
  {
    name: "North Atlantic",
    description:
      "Design a poster with live type, color and waves. Run to download an SVG.",
    icon: PanelsTopLeft,
    create: initial,
  },
  {
    name: "Sea to Sand",
    description:
      "Loop through a JSON list. Replace Sea with Sand and keep every other word.",
    icon: Repeat2,
    create: tides,
  },
  {
    name: "Print shop",
    description:
      "Price a poster order and offer free shipping above a threshold.",
    icon: Split,
    create: printShop,
  },
  {
    name: "CV Review",
    icon: FileText,
    description:
      "Edit Mira Linden’s YAML, review five PDF pages and approve the download.",
    create: () => cvReview(yaml),
  },
];
export function Examples({ workflows }: { workflows: Manager }) {
  const [open, setOpen] = useState(false);
  const guide = document.getElementById("root")?.dataset.guide;
  return (
    <>
      <button
        className="examples-button"
        title="Example workflows"
        aria-label="Example workflows"
        onClick={() => setOpen(true)}
      >
        <GalleryHorizontalEnd />
        <span>Examples</span>
      </button>
      {open && (
        <Modal title="Example workflows" close={() => setOpen(false)}>
          <section className="examples">
            <p>
              Open a fresh copy in a new tab. Edits and runs stay in this
              browser.
            </p>
            {examples.map(({ name, description, icon: Icon, create }) => (
              <button
                key={name}
                onClick={() => {
                  workflows.importFile(name, create());
                  setOpen(false);
                }}
              >
                <Icon />
                <span>
                  <strong>{name}</strong>
                  {description}
                </span>
                <ChevronRight />
              </button>
            ))}
            {guide && (
              <a href={guide} target="_blank" rel="noopener noreferrer">
                <BookOpen size={16} />
                Read the demo guide
              </a>
            )}
          </section>
        </Modal>
      )}
    </>
  );
}
