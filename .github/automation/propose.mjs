import { execFileSync } from "node:child_process";
import { writeFileSync, appendFileSync } from "node:fs";
import {
  app,
  ts,
  php,
  read,
  studio,
  stable,
  bump,
  compare,
  packageVersion,
} from "./version.mjs";

const repo = process.env.GITHUB_REPOSITORY;
const run = (tool, ...args) =>
  execFileSync(tool, args, { encoding: "utf8" }).trim();
const save = (file, data, indent = 2) =>
  writeFileSync(file, JSON.stringify(data, null, indent) + "\n");
const installFlags = [
  "--ignore-scripts",
  "--package-lock-only",
  "--save-exact",
  "--no-audit",
  "--no-fund",
];
const composerFlags = [
  "--no-interaction",
  "--no-plugins",
  "--no-scripts",
  "--no-install",
];
const latest = (name) =>
  stable(run("npm", "view", name, "dist-tags.latest", "--prefer-online"));
const pin = (name, v) => name + "@" + stable(v);

function release(kind) {
  const isPHP = repo === "judus/aldente-php";
  const file = isPHP ? "workbench/composer.json" : "package.json";
  const pkg = read(file);
  const current = packageVersion(repo, pkg);
  const next = bump(current, kind);
  run("git", "merge-base", "--is-ancestor", "v" + current, "HEAD");
  if (isPHP) {
    pkg.repositories[0].options.versions[php] = next;
    pkg.require[php] = "^" + next;
    save(file, pkg, 4);
    run("composer", "-d", "workbench", "update", php, ...composerFlags);
  } else
    run("npm", "version", next, "--no-git-tag-version", "--ignore-scripts");
  return {
    title: "Release " + repo.split("/")[1] + " v" + next,
    branch: "release/v" + next,
    files: isPHP
      ? [file, "workbench/composer.lock"]
      : [file, "package-lock.json"],
  };
}

async function json(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw Error(url + " returned " + response.status);
  return response.json();
}

async function dependencies() {
  const files = ["package.json", "package-lock.json"];
  let target, version;
  switch (repo) {
    case "judus/aldente-ts":
    case "judus/aldente-php": {
      version = latest(app);
      target = "aldente-app";
      if (repo === "judus/aldente-ts") {
        if (compare(version, read("package.json").dependencies[app]) <= 0)
          return;
        run("npm", "install", ...installFlags, pin(app, version));
      } else {
        const lock = read("studio.lock.json");
        if (compare(version, studio(lock)) <= 0) return;
        lock.version = version;
        save("studio.lock.json", lock);
        files.splice(0, files.length, "studio.lock.json");
      }
      break;
    }
    case "judus/aldente.maduser.net": {
      version = latest(ts);
      target = "aldente-ts";
      const current = read("package.json").dependencies;
      if (compare(version, current[ts]) <= 0) return;
      const deps = JSON.parse(
        run("npm", "view", pin(ts, version), "dependencies", "--json"),
      );
      if (compare(deps[app], current[app]) < 0)
        throw Error("The new runtime would downgrade Studio");
      run(
        "npm",
        "install",
        ...installFlags,
        pin(ts, version),
        pin(app, deps[app]),
      );
      break;
    }
    case "judus/aldente-laravel.maduser.net": {
      target = "aldente-php";
      const index = await json(
        "https://repo.packagist.org/p2/" + php + ".json",
      );
      const releases = index.packages[php]
        .map((p) => p.version.replace(/^v/, ""))
        .filter((v) => /^\d+\.\d+\.\d+$/.test(v))
        .sort(compare);
      version = stable(releases.at(-1));
      const installed = () =>
        read("composer.lock").packages.find((p) => p.name === php);
      if (compare(version, installed().version.replace(/^v/, "")) <= 0) return;
      run(
        "composer",
        "require",
        php + ":^" + version,
        "--no-update",
        "--no-plugins",
        "--no-scripts",
        "--no-interaction",
      );
      run("composer", "update", php + ":" + version, ...composerFlags);
      const locked = installed();
      if (
        locked.version.replace(/^v/, "") !== version ||
        !/^[a-f0-9]{40}$/.test(locked.source.reference)
      )
        throw Error("Unexpected Composer resolution");
      const manifest = await json(
        "https://raw.githubusercontent.com/judus/aldente-php/" +
          locked.source.reference +
          "/studio.lock.json",
      );
      const required = studio(manifest);
      if (compare(required, read("package.json").devDependencies[app]) < 0)
        throw Error("The new PHP package would downgrade Studio");
      run("npm", "install", ...installFlags, "--save-dev", pin(app, required));
      files.push("composer.json", "composer.lock");
      break;
    }
    default:
      throw Error("Unsupported consumer " + repo);
  }
  return {
    title: "Update " + target + " to " + version + " and align Studio",
    branch: "dependencies/" + target + "-" + version,
    files,
  };
}

const plan =
  process.argv[2] === "dependencies"
    ? await dependencies()
    : release(process.argv[2]);
if (!plan) console.log("Dependencies are current.");
else {
  run("git", "add", "--", ...plan.files);
  console.log(plan.title + "\n" + run("git", "diff", "--cached", "--stat"));
  if (!run("git", "diff", "--cached", "--name-only"))
    throw Error("Expected package metadata changes");
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      "title=" + plan.title + "\nbranch=" + plan.branch + "\n",
    );
}
