// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites (B480): how Team, the invite sheet and their routes are
// wired. Screens and route files don't load in node, so they are read from disk.
import { describe, expect, it } from "vitest";

interface Entry {
  name: string;
  isDirectory(): boolean;
}
// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { withFileTypes: true }): Entry[];
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const src = new URL("../../", import.meta.url);
/** The file's code without comments; a file that is not there yet is empty. */
const read = (path: string) => {
  const url = new URL(path, src);
  if (!fs.existsSync(url)) return "";
  return fs.readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
};
/** Every code file of a feature, without its tests and fakes. */
const files = (dir: string): string[] =>
  fs.readdirSync(new URL(`${dir}/`, src), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.ts$|^fake-/.test(entry.name) ? [read(path)] : [];
  });
const code = (feature: string) => files(`features/${feature}`).join("\n");

describe("routes", () => {
  it("Given the Team row or a link in Team is pressed, then Team is a page and the invite is a sheet, each with its screen", () => {
    const layout = read("app/_layout.tsx");
    const line = (name: string) =>
      layout.split("<Stack.Screen").find((part) => part.includes(`name="${name}"`)) ?? "";

    expect(read("app/team/[businessId].tsx")).toMatch(/<TeamScreen\b/);
    expect(line("team/[businessId]")).not.toBe("");
    expect(line("team/[businessId]")).not.toMatch(/presentation|sheetOptions/);
    expect(line("team/invite/[businessId]")).toContain("options={fullSheetOptions(Platform.OS)}");
  });

  it('Given Get started\'s "Invite your first tech", then it opens the same form', () => {
    // Its address, with no invite in it, is pinned in board/get-started.test.ts.
    const route = read("app/team/invite/[businessId].tsx");
    const screens = code("team");

    expect(read("features/board/get-started.ts")).toMatch(
      /invite_tech: .*`\/team\/invite\/\$\{id\}`/,
    );
    expect(route).toMatch(/<InviteScreen\b/);
    expect(screens.match(/\bcreateInviteFlow\(\{/g)).toHaveLength(1);
  });
});

describe("the link stays in the flow", () => {
  it("Given an invite is made, then no code of the feature keeps it in a mutation, in storage, in a route or in a log", () => {
    const team = code("team");
    // The join side (B38) has its own rules.
    const flow = read("features/team/invite-flow.ts");

    expect(flow).not.toBe("");
    expect(team).not.toMatch(/\buseMutation\b|\bdeviceStorage\b|\bAsyncStorage\b|\bconsole\./);
    expect(flow).not.toMatch(/setQueryData|\brouter\b|setParams/);
  });

  it("Given Messages or WhatsApp is opened, then the phone is not asked first (`canOpenURL` needs a new build)", () => {
    const team = code("team");

    expect(team).toContain("openURL(");
    expect(team).not.toContain("canOpenURL");
  });
});

describe("old parts", () => {
  it("Given Team is there, then the old invite row and its share sheet words are gone", () => {
    const words = read("i18n/en.ts");
    const team = code("team");

    expect(team).not.toMatch(/\bshareInvite\b|\bInviteTechLink\b|\bInviteTechScreen\b/);
    expect(read("app/(tabs)/me.tsx")).not.toContain("InviteTechLink");
    expect(words).not.toContain('"Share invite link"');
  });
});
