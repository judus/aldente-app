import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { php, stable, packageVersion, read } from "./version.mjs";

export function verifyNpm(data, name, version, integrity) {
  if (
    data.name !== name ||
    data.version !== version ||
    data.dist?.integrity !== integrity
  )
    throw Error(
      "Published npm artifact differs from the checked archive. Never replace an existing version.",
    );
}

export function verifyComposer(data, version, sha) {
  const entry = data.packages[php].find(
    (item) => item.version === "v" + version,
  );
  if (!entry) return false;
  if (entry.source?.reference !== sha)
    throw Error("Packagist reports a different commit");
  return true;
}

async function registry(mode) {
  const {
    VERSION: version,
    GITHUB_SHA: sha,
    GITHUB_REPOSITORY: repo,
  } = process.env;
  stable(version);
  const isPHP = repo === "judus/aldente-php";
  const manifest = read(isPHP ? "workbench/composer.json" : "package.json");
  if (packageVersion(repo, manifest) !== version)
    throw Error("Unexpected release version");
  const url = isPHP
    ? "https://repo.packagist.org/p2/" + php + ".json"
    : "https://registry.npmjs.org/" +
      manifest.name.replace("/", "%2f") +
      "/" +
      version;
  const integrity = isPHP
    ? null
    : "sha512-" +
      createHash("sha512")
        .update(readFileSync(process.argv[3]))
        .digest("base64");
  for (let attempt = 0; attempt < 30; attempt++) {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(12000),
      headers: { "cache-control": "no-cache" },
    });
    if (response.ok) {
      const data = await response.json();
      if (!isPHP) verifyNpm(data, manifest.name, version, integrity);
      if (!isPHP || verifyComposer(data, version, sha)) {
        console.log("verified");
        return;
      }
    } else if (response.status !== 404)
      throw Error(url + " returned " + response.status);
    if (mode === "probe") {
      console.log("missing");
      return;
    }
    await delay(10000);
  }
  throw Error(
    "Timed out waiting for registry confirmation. Inspect the registry and rerun the failed job.",
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await registry(process.argv[2]);
