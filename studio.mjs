import { createServer } from "vite";
import { runner } from "@werft/poster-engine/server";
import { once } from "node:events";
const local = process.env.WERFT_RUNNER ? undefined : runner();
if (local) {
  local.listen(8010, "127.0.0.1");
  await once(local, "listening");
}
try {
  const studio = await createServer({
    server: { host: "127.0.0.1", port: 3410, strictPort: true },
  });
  await studio.listen();
  studio.printUrls();
  await once(studio.httpServer, "close");
} finally {
  local?.close();
}
