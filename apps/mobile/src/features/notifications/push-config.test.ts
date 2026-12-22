// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup (B359): the push library is set up in
// app.json (config plugin, not ios/), and iOS may show job offers through Focus (time-sensitive).
import { describe, expect, it } from "vitest";

// The app has no @types/node (React Native types only), so type just the fs call we use.
interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;

const mobileRoot = new URL("../../../", import.meta.url);
const readJson = (path: string) => JSON.parse(fs.readFileSync(new URL(path, mobileRoot), "utf8"));

describe("push app config", () => {
  it("Given app.json, when it is read, then the expo-notifications plugin is listed and ios.entitlements has com.apple.developer.usernotifications.time-sensitive set to true", () => {
    const expo = readJson("app.json").expo;

    const plugins = (expo.plugins as unknown[]).map((plugin) =>
      Array.isArray(plugin) ? plugin[0] : plugin,
    );

    expect(plugins).toContain("expo-notifications");
    expect(expo.ios.entitlements?.["com.apple.developer.usernotifications.time-sensitive"]).toBe(
      true,
    );
  });

  it("Given the mobile package.json, when it is read, then expo-notifications and expo-device are SDK 58 versions (~58)", () => {
    const dependencies = readJson("package.json").dependencies as Record<string, string>;

    expect(dependencies["expo-notifications"]).toMatch(/^~58\./);
    expect(dependencies["expo-device"]).toMatch(/^~58\./);
  });
});
