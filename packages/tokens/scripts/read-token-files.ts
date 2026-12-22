// Reads the DTCG files of src/json/ (Node only: the writer and tests use it, never shipped code).
import { readdirSync, readFileSync } from "node:fs";

const jsonDir = new URL("../src/json/", import.meta.url);

export function readTokenFiles(): Record<string, unknown> {
  const names = readdirSync(jsonDir).filter((name) => name.endsWith(".tokens.json"));
  return Object.fromEntries(
    names.map((name) => [name, JSON.parse(readFileSync(new URL(name, jsonDir), "utf8"))]),
  );
}
