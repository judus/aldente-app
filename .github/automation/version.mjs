import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const app = "@maduser/aldente-app";
export const ts = "@maduser/aldente-ts";
export const php = "maduser/aldente-php";
export const read = (file) => JSON.parse(readFileSync(file, "utf8"));

export function stable(value) {
  if (
    typeof value !== "string" ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value) ||
    !value.split(".").map(Number).every(Number.isSafeInteger)
  )
    throw Error("Expected a stable X.Y.Z version, received " + value);
  return value;
}

export function bump(value, kind) {
  const index = ["major", "minor", "patch"].indexOf(kind);
  if (index === -1) throw Error("Select major, minor or patch");
  return stable(
    stable(value)
      .split(".")
      .map((n, i) => (i < index ? n : i === index ? Number(n) + 1 : 0))
      .join("."),
  );
}

export function compare(a, b) {
  const parts = stable(b).split(".");
  return stable(a)
    .split(".")
    .reduce((diff, n, i) => diff || Number(n) - Number(parts[i]), 0);
}

export function studio(manifest) {
  if (
    manifest.package !== app ||
    !Number.isSafeInteger(manifest.api) ||
    manifest.api < 1
  )
    throw Error("Invalid Studio manifest");
  return stable(manifest.version);
}

export function packageVersion(repo, manifest) {
  if (repo === "judus/aldente-php") {
    if (manifest.name !== "maduser/aldente-workbench")
      throw Error("Expected the PHP workbench");
    return stable(manifest.repositories[0].options.versions[php]);
  }
  if (
    !["judus/aldente-app", "judus/aldente-ts"].includes(repo) ||
    manifest.name !== repo.replace("judus/", "@maduser/")
  )
    throw Error("Package and repository do not match");
  return stable(manifest.version);
}

export function validateChange(previous, current) {
  if (previous === current) return false;
  if (
    !["major", "minor", "patch"].some(
      (kind) => bump(previous, kind) === current,
    )
  )
    throw Error("Expected one semantic version increment");
  return true;
}

function check() {
  const {
    GITHUB_REPOSITORY: repo,
    BASE_SHA: base,
    GITHUB_OUTPUT: output,
  } = process.env;
  const isPHP = repo === "judus/aldente-php";
  const file = isPHP ? "workbench/composer.json" : "package.json";
  const current = packageVersion(repo, read(file));
  const lock = isPHP
    ? read("workbench/composer.lock").packages.find((p) => p.name === php)
        ?.version
    : read("package-lock.json").packages[""].version;
  if (current !== lock) throw Error("Package and lockfile versions differ");
  if (!/^[a-f\d]{40}$/.test(base)) throw Error("Missing base commit");
  const previous = packageVersion(
    repo,
    JSON.parse(
      execFileSync("git", ["show", base + ":" + file], { encoding: "utf8" }),
    ),
  );
  if (validateChange(previous, current)) {
    if (
      process.env.GITHUB_EVENT_NAME === "pull_request" &&
      process.env.GITHUB_HEAD_REF !== "release/v" + current
    )
      throw Error("Use Release on main to prepare a version PR");
    execFileSync("git", ["merge-base", "--is-ancestor", "v" + previous, base]);
    appendFileSync(output, "version=" + current + "\n");
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv[2] === "studio")
    console.log(studio(read("studio.lock.json")));
  else if (process.argv[2] === "check") check();
  else throw Error("Expected check or studio");
}
