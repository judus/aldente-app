import { createServer } from "node:http";
import { workflowBytes } from "@maduser/aldente/graph";
import { parse, execute } from "./index.js";
import { pathToFileURL } from "node:url";
export function runner() {
  return createServer({ requestTimeout: 10000 }, async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    function reply(status: number, body: unknown) {
      res.writeHead(status);
      res.end(JSON.stringify(body));
    }
    if (req.url !== "/runs" || req.method !== "POST")
      return reply(404, { error: "Use POST /runs" });
    if (req.headers["content-type"]?.split(";")[0] !== "application/json")
      return reply(415, { error: "Expected JSON" });
    const chunks: Buffer[] = [];
    let bytes = 0;
    try {
      for await (const part of req) {
        bytes += part.length;
        if (bytes > workflowBytes)
          return reply(413, { error: "Workflow exceeds 256 KiB" });
        chunks.push(part);
      }
      const doc = parse(JSON.parse(Buffer.concat(chunks).toString()));
      reply(200, execute(doc));
    } catch (e) {
      reply(400, { error: e instanceof Error ? e.message : "Invalid request" });
    }
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.PORT ?? 8010);
  runner().listen(port, "127.0.0.1", () =>
    console.log("Poster runner listening on 127.0.0.1:" + port),
  );
}
