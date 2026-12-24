import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const target = new URL("dist-demo/", import.meta.url);
const { version } = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
);
writeFileSync(
  new URL("package.json", target),
  JSON.stringify(
    {
      name: "@aldente-example/browser",
      private: true,
      version,
      files: ["index.html", "assets"],
    },
    null,
    2,
  ),
);
execFileSync(
  "npm",
  ["pack", "--ignore-scripts", "--pack-destination", "../../.."],
  { cwd: target, stdio: "inherit" },
);
