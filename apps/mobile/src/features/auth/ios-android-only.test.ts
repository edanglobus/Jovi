// Spec: agent-os/specs/2026-12-14-2230-remove-expo-web. Guard for ADR 0016: apps/mobile is
// iOS and Android only. Reads files, since the storage files import React Native and Expo,
// which do not load in node.
import { describe, expect, it } from "vitest";

// The app has no @types/node (React Native types only), so type just the fs calls we use.
interface Entry {
  name: string;
  isDirectory(): boolean;
}
interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { withFileTypes: true }): Entry[];
}
const nodeProcess = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process;
const fs = nodeProcess.getBuiltinModule("node:fs") as Fs;

const mobileRoot = new URL("../../../", import.meta.url);
const read = (path: string) => fs.readFileSync(new URL(path, mobileRoot), "utf8");

const sourceFiles = (dir: string): string[] =>
  fs.readdirSync(new URL(`${dir}/`, mobileRoot), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(path);
    const isSource = /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".test.ts");
    return isSource ? [path] : [];
  });

describe("iOS and Android only", () => {
  it("given apps/mobile/app.json, then it has no web block", () => {
    const appJson = JSON.parse(read("app.json"));

    const web = appJson.expo?.web ?? appJson.web;

    expect(web).toBeUndefined();
  });

  it("given apps/mobile/package.json, then it has no web script and no react-native-web or react-dom dependency", () => {
    const pkg = JSON.parse(read("package.json"));

    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };

    expect(pkg.scripts?.web).toBeUndefined();
    expect(allDeps["react-native-web"]).toBeUndefined();
    expect(allDeps["react-dom"]).toBeUndefined();
  });

  it('given the apps/mobile/src source files, then none checks Platform.OS === "web" or Platform.OS !== "web"', () => {
    const files = sourceFiles("src");

    const offenders = files.filter((file) =>
      /Platform\.OS\s*[!=]==\s*["']web["']/.test(read(file)),
    );

    expect(files.length).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  });

  it("given the apps/mobile/src source files, then none reads sessionStorage or localStorage", () => {
    const files = sourceFiles("src");

    const offenders = files.filter((file) => /\b(sessionStorage|localStorage)\b/.test(read(file)));

    expect(offenders).toEqual([]);
  });

  it("given device-storage.ts, then deviceStorage is the chunked secure-store (job draft and close outbox stay in the keychain or keystore)", () => {
    const source = read("src/features/auth/device-storage.ts");

    const assignment = source.match(/export const deviceStorage[^=]*=\s*([^;]+);/)?.[1]?.trim();

    expect(assignment).toBe("createChunkedStorage(SecureStore)");
    expect(source).not.toMatch(/\bPlatform\b/);
  });

  it("given supabase-auth-client.ts, then the session storage is always the chunked secure-store and token refresh always follows AppState", () => {
    const source = read("src/features/auth/supabase-auth-client.ts");

    // An option of the client itself (4 spaces in), never inside another `{ }`.
    const storageIsAlways =
      /new \w+\(\{\n(?: {4}.*\n)*? {4}storage: createHeldStorage\(createChunkedStorage\(SecureStore\)\),\n/.test(
        source,
      );

    expect(storageIsAlways).toBe(true);
    expect(source).toMatch(/\n {2}AppState\.addEventListener\("change"/);
    expect(source).not.toMatch(/\bPlatform\b/);
  });
});
