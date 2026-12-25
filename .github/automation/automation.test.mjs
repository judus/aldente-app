import test from "node:test";
import assert from "node:assert/strict";
import {
  app,
  php,
  studio,
  stable,
  compare,
  bump,
  validateChange,
  packageVersion,
} from "./version.mjs";
import { verifyComposer, verifyNpm } from "./registry.mjs";

test("Only a single stable increment can trigger publication", () => {
  for (const [kind, next] of Object.entries({
    patch: "0.9.10",
    minor: "0.10.0",
    major: "1.0.0",
  })) {
    assert.equal(bump("0.9.9", kind), next);
    assert.equal(validateChange("0.9.9", next), true);
  }
  assert.equal(validateChange("0.4.0", "0.4.0"), false);
  assert.ok(compare("0.10.0", "0.9.9") > 0);
  for (const v of ["0.3.9", "0.4.2", "0.5.1", "0.4.1-rc", "0.4.01", "1.0.0\n"])
    assert.throws(() => validateChange("0.4.0", v));
  assert.throws(() => stable(undefined));
  assert.throws(() => bump("0.4.0", "latest"));
});
test("Package identity and Studio compatibility belong to the consumer", () => {
  const pkg = { name: app, version: "1.0.0" };
  assert.equal(packageVersion("judus/aldente-app", pkg), "1.0.0");
  assert.throws(() => packageVersion("judus/aldente-ts", pkg));
  assert.equal(studio({ package: app, version: pkg.version, api: 1 }), "1.0.0");
  assert.throws(() => studio({ package: "other", version: "0.4.0", api: 1 }));
  assert.throws(() => studio({ package: app, version: "^1", api: 1 }));
});
test("Resume only if the published bytes or Composer reference match", () => {
  const record = {
    name: app,
    version: "0.4.1",
    dist: { integrity: "checked" },
  };
  verifyNpm(record, app, "0.4.1", "checked");
  assert.throws(() => verifyNpm(record, app, "0.4.1", "different"));
  const data = {
    packages: { [php]: [{ version: "v0.4.1", source: { reference: "abc" } }] },
  };
  assert.equal(verifyComposer(data, "0.4.0", "abc"), false);
  assert.equal(verifyComposer(data, "0.4.1", "abc"), true);
  assert.throws(() => verifyComposer(data, "0.4.1", "def"));
});
