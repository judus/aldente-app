import {
  readFileSync,
  writeFileSync,
  globSync,
  copyFileSync,
  mkdirSync,
} from "node:fs";
import { dirname } from "node:path";
for (const file of globSync("src/**/*.css")) {
  const target = "lib/" + file.slice(4);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(file, target);
}
const manifest = JSON.parse(readFileSync("dist/.vite/manifest.json", "utf8"));
const pkg = JSON.parse(readFileSync("../../package.json", "utf8"));
manifest["index.html"].css = [manifest["style.css"].file];
writeFileSync("dist/.vite/manifest.json", JSON.stringify(manifest, null, 2));
writeFileSync(
  "dist/release.json",
  JSON.stringify({ package: pkg.name, version: pkg.version, api: 1 }),
);
