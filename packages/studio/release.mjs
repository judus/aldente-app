import { readFileSync, writeFileSync } from "node:fs";
const manifest = JSON.parse(readFileSync("dist/.vite/manifest.json", "utf8"));
const pkg = JSON.parse(readFileSync("../../package.json", "utf8"));
manifest["index.html"].css = [manifest["style.css"].file];
writeFileSync("dist/.vite/manifest.json", JSON.stringify(manifest, null, 2));
const css = manifest["index.html"].css.map((file) => `import "./${file}";`);
writeFileSync(
  "dist/mount.js",
  [
    ...css,
    `export {mountStudio} from "./${manifest["src/mount.tsx"].file}";`,
  ].join("\n"),
);
writeFileSync(
  "dist/release.json",
  JSON.stringify({ package: pkg.name, version: pkg.version, api: 1 }),
);
