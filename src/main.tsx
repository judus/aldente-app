import { createRoot } from "react-dom/client";
import { StrictMode } from "react";
import "@werft/graph-web/style.css";
import "./studio.css";
import "./workflows.css";
import { Studio } from "./Studio.js";
import { openStorage } from "./workflowStorage.js";
import { message } from "./workflows.js";
const root = document.getElementById("root");
if (!root) throw Error("Missing root");
const app = createRoot(root);
openStorage(() =>
  app.render(
    <section className="startup" role="status">
      <h2>Waiting to upgrade workflow storage</h2>
      <p>
        Save your work and close other Werft Graph tabs in this browser. The
        upgrade will continue automatically.
      </p>
    </section>,
  ),
)
  .then((storage) =>
    app.render(
      <StrictMode>
        <Studio storage={storage} />
      </StrictMode>,
    ),
  )
  .catch((e) =>
    app.render(
      <section className="startup" role="alert">
        <h2>Couldn't open your workflows</h2>
        <p>{message(e)}</p>
        <p>Browser storage was left untouched.</p>
        <button onClick={() => location.reload()}>Try again</button>
      </section>,
    ),
  );
