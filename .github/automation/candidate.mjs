import { writeFileSync } from "node:fs";
import { read, studio } from "./version.mjs";

const [, , file, lock] = process.argv;
const candidate = read(file);
const expected = read(lock);
studio(expected);
if (candidate.api !== expected.api)
  throw Error("Studio API requires a coordinated PHP change");
expected.version = studio(candidate);
writeFileSync(lock, JSON.stringify(expected));
