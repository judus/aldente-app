import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { Editor, Field, type Card, type Cable } from "@werft/graph-web";
import "@werft/graph-web/style.css";
function Demo() {
  const [value, set] = useState(3);
  const [links, link] = useState<Cable[]>([]);
  const [selection, select] = useState<string[]>([]);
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
      portsBelow: true,
      body: <output>{value}</output>,
    },
  ];
  return (
    <Editor
      cards={cards}
      cables={links}
      selection={selection}
      onSelect={select}
      onMove={() => {}}
      onDisconnect={() => link([])}
      onConnect={(c) => link([c])}
      initialView={{ x: 0, y: 0, zoom: 1.25 }}
    />
  );
}
createRoot(document.body).render(<Demo />);
