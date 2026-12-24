import { z } from "zod";
import { workflowBytes, type Values } from "@maduser/aldente/graph";

// tEXt stores an ASCII JSON document with escaped Unicode. No image decoding is needed.
const signature = [137, 80, 78, 71, 13, 10, 26, 10];
const keyword = new TextEncoder().encode("aldente.workflow\0");
const maxSnapshot = 4 * 1024 * 1024;
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
async function extractPng(file: Blob) {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!signature.every((v, i) => head[i] === v))
    throw Error("Invalid PNG signature.");
  let start = 8;
  for (let count = 0; start + 12 <= file.size && count < 10000; count++) {
    const header = new DataView(
      await file.slice(start, start + 8).arrayBuffer(),
    );
    const size = header.getUint32(0);
    const end = start + 8 + size;
    if (end + 4 > file.size) throw Error("Truncated PNG.");
    if (
      header.getUint32(4) === 0x74455874 &&
      size <= maxSnapshot + keyword.length
    ) {
      const chunk = new Uint8Array(
        await file.slice(start + 4, end + 4).arrayBuffer(),
      );
      if (keyword.every((v, i) => chunk[i + 4] === v)) {
        if (
          crc32(chunk.subarray(0, -4)) !==
          new DataView(chunk.buffer).getUint32(size + 4)
        )
          throw Error("Damaged workflow metadata.");
        return new TextDecoder("utf-8", { fatal: true }).decode(
          chunk.subarray(4 + keyword.length, -4),
        );
      }
    }
    if (header.getUint32(4) === 0x49454e44) break;
    start = end + 4;
  }
  throw Error("No embedded AlDente workflow found.");
}
export async function readWorkflow(file: Blob, png: boolean) {
  if (!png && file.size > maxSnapshot) throw Error("Workflow file too large");
  const text = png ? await extractPng(file) : await file.text();
  const data: unknown = JSON.parse(text);
  let inputs: Values = {};
  if (data && typeof data === "object" && "runInputs" in data) {
    inputs = z
      .record(
        z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,63}$/),
        z.union([z.string(), z.boolean(), z.number()]),
      )
      .parse(data.runInputs);
    delete data.runInputs;
  } else if (!png && file.size > workflowBytes)
    throw Error("Workflow exceeds 256 KiB");
  return { data, inputs };
}
