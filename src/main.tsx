import { createRoot } from "react-dom/client";
import { StrictMode } from "react";
import "@werft/graph-web/style.css";
import "./studio.css";
import { Studio } from "./Studio.js";
const root = document.getElementById("root");
if (!root) throw Error("Missing root");
createRoot(root).render(
  <StrictMode>
    <Studio />
  </StrictMode>,
);
