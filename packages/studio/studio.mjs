import { createServer } from "vite";
import { runner } from "@aldente-example/poster/server";
import { once } from "node:events";

// The runner shares this process's lifetime. Vite replaces its HTTP server
// during configuration reloads without exiting the process.
if (!process.env.ALDENTE_RUNNER) {
  const local = runner();
  local.listen(8010, "127.0.0.1");
  await once(local, "listening");
}
const studio = await createServer({
  mode: "poster",
  server: { host: "127.0.0.1", port: 3410, strictPort: true },
});
await studio.listen();
studio.printUrls();
