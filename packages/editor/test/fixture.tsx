import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Editor,
  Field,
  InputSlot,
  type Card,
  type Cable,
} from "@maduser/aldente-app/editor";
import "@maduser/aldente-app/editor.css";
function Demo() {
  const [value, set] = useState(3);
  const [enabled, setEnabled] = useState(false);
  const [links, link] = useState<Cable[]>([]);
  const [selection, select] = useState<string[]>([]);
  const [collapsed, fold] = useState(false);
  const cards: Card[] = [
    {
      id: "a",
      title: "Custom",
      width: 240,
      position: { x: 100, y: 90 },
      inputs: [],
      outputs: [
        { id: "data", label: "Signal", at: { x: 225, y: 90 }, color: "cyan" },
      ],
      custom: { height: 110, drag: { x: 0, y: 0, width: 240, height: 38 } },
      body: (
        <div style={{ padding: 12 }}>
          Custom face
          <Field
            kind="integer"
            label="Gain"
            value={value}
            onChange={set}
            min={1}
            max={9}
          />
        </div>
      ),
    },
    {
      id: "b",
      title: "Sink",
      width: 200,
      position: { x: 430, y: 100 },
      inputs: [{ id: "in", label: "Receive", color: "orange" }],
      outputs: [],
      size: { width: 200, height: 240 },
      collapsed,
      portsBelow: true,
      body: (
        <>
          <output>{value}</output>
          <Field
            kind="toggle"
            label="Enabled"
            value={enabled}
            onChange={setEnabled}
          />
          <details>
            <summary>Parameters</summary>
            <div style={{ position: "relative" }}>
              <InputSlot id="in" />
              <Field
                kind="integer"
                label="Level"
                value={value}
                onChange={set}
                min={1}
                max={9}
              />
            </div>
          </details>
        </>
      ),
    },
  ];
  if (location.search === "?bottom")
    cards.push({
      id: "row",
      title: "Processor",
      width: 220,
      position: { x: 100, y: 310 },
      inputs: [{ id: "back", label: "Back", color: "orange" }],
      outputs: [{ id: "next", label: "Next", color: "cyan" }],
      bottomPorts: ["next", "back"],
      size: { width: 220, height: 170 },
      collapsed,
      body: null,
    });
  return (
    <Editor
      cards={cards}
      cables={links}
      selection={selection}
      onSelect={select}
      onCollapse={(_, closed) => fold(closed)}
      onMove={() => {}}
      onDisconnect={() => link([])}
      onConnect={(c) => link([c])}
      initialView={{ x: 0, y: 0, zoom: 1.25 }}
    />
  );
}
createRoot(document.body).render(<Demo />);
