import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const target = new URL("dist-demo/", import.meta.url);
const { version } = JSON.parse(
  readFileSync(new URL("./demo.json", import.meta.url), "utf8"),
);
writeFileSync(
  new URL("package.json", target),
  JSON.stringify(
    {
      name: "@aldente-example/browser",
      private: true,
      version,
      files: [
        "index.html",
        "assets",
        "font-licenses.txt",
        "typescript-notices.txt",
      ],
    },
    null,
    2,
  ),
);
writeFileSync(
  new URL("font-licenses.txt", target),
  ["FONT-LICENSE.txt", "LIBERATION-LICENSE.txt"]
    .map((file) =>
      readFileSync(
        new URL("../../examples/cv-studio/assets/" + file, import.meta.url),
        "utf8",
      ),
    )
    .join("\n"),
);
writeFileSync(
  new URL("typescript-notices.txt", target),
  ["LICENSE.txt", "ThirdPartyNoticeText.txt"]
    .map((file) =>
      readFileSync(
        new URL("../../node_modules/typescript/" + file, import.meta.url),
        "utf8",
      ),
    )
    .join("\n"),
);
execFileSync(
  "npm",
  ["pack", "--ignore-scripts", "--pack-destination", "../../.."],
  { cwd: target, stdio: "inherit" },
);
