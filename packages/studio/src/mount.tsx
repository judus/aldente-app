import { createRoot } from "react-dom/client";
import { StrictMode } from "react";
export function mountStudio() {
  const root = document.getElementById("root");
  if (!root) throw Error("Missing root");
  const app = createRoot(root);
  return import("./app/load.js")
    .then(async ({ openStorage, Studio }) => {
      const storage = await openStorage(() =>
        app.render(
          <section className="startup" role="status">
            <h2>Waiting to upgrade workflow storage</h2>
            <p>
              Save your work and close other AlDente Studio tabs in this
              browser. The upgrade will continue automatically.
            </p>
          </section>,
        ),
      );
      app.render(
        <StrictMode>
          <Studio storage={storage} />
        </StrictMode>,
      );
    })
    .catch((e) =>
      app.render(
        <section className="startup" role="alert">
          <h2>Couldn't open your workflows</h2>
          <p>{e instanceof Error ? e.message : String(e)}</p>

          <button onClick={() => location.reload()}>Try again</button>
        </section>,
      ),
    );
}
