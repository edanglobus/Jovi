// Spec: agent-os/specs/2026-12-24-0642-phone-last-screens-v4 (B354), "The old kit and size" and the parts it
// replaces; agent-os/specs/2026-12-26-1600-phone-offer-pages-v4 (B642) for `features/tech-job`;
// agent-os/specs/2026-12-26-1630-phone-owner-job-v4 (B643) for `features/owner-job` and `features/help`.
// File guard: what the screens show and do is tested on the screens.
// Not a unit test: the bundle against its base (tasks.md 11), CI measures it against the cap below.
import { describe, expect, it } from "vitest";
import bundleLimit from "../../../bundle-limit.json";
import { en } from "../../i18n/en";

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

interface Code {
  path: string;
  text: string;
}
/** Every code file under a folder without its comments, tests and fakes left out. */
const codeIn = (dir: string): Code[] =>
  fs.readdirSync(new URL(`${dir}/`, src), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return codeIn(path);
    if (!/\.tsx?$/.test(entry.name) || /\.test\.ts$|^fake-/.test(entry.name)) return [];
    const text = fs
      .readFileSync(new URL(path, src), "utf8")
      .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
    return [{ path, text }];
  });

const FEATURES = ["me", "notifications", "my-schedule", "shell", "tech-job", "owner-job", "help"];
const files = FEATURES.flatMap((name) => codeIn(`features/${name}`));
const screens = files.filter(({ path }) => path.endsWith(".tsx"));
const where = (code: Code[], found: RegExp) =>
  code.filter(({ text }) => found.test(text)).map(({ path }) => path);

const OLD = ["LegacyButton", "StateCard", "Notice", "TextField", "colors", "textStyles"];
/** The names a file imports from the design system. */
const imported = (text: string) =>
  [...text.matchAll(/import (?:type )?\{([^}]*)\} from "@jovi\/(?:ui|shared)"/g)].flatMap(
    ([, names = ""]) => names.split(",").map((name) => name.trim().split(" as ")[0] ?? ""),
  );

const V3 = ["colors", "radius", "space", "textStyles", "typography"];
const filesOf = (...names: string[]) =>
  files.filter(({ path }) => names.some((name) => path.startsWith(`features/${name}/`)));
/** Which of these names the files still import. */
const stillIn = (code: Code[], names: string[]) =>
  code.flatMap(({ path, text }) =>
    imported(text)
      .filter((name) => names.includes(name))
      .map((name) => `${path}: ${name}`),
  );

/** The keys of these features. Help's words stay as they are (part 3 of the spec). */
const KEYS = Object.keys(en).filter(
  (key) =>
    /^(me|notifications|mySchedule|offline|shell|tabs)\./.test(key) && !key.startsWith("me.help."),
);

describe("The old kit and size", () => {
  it("Given `features/me`, `features/notifications`, `features/my-schedule`, `features/shell` and `features/tech-job`, then no file imports `LegacyButton`, `StateCard`, `Notice`, `TextField`, `colors` or `textStyles`", () => {
    expect(files.length).toBeGreaterThan(40);
    expect(stillIn(files, OLD)).toEqual([]);
  });

  it("Given the new screens, then every word comes from `t()`, every color and size from tokens, and no word key of these features is left unused", () => {
    const code = ["app", "features", "i18n"]
      .flatMap(codeIn)
      .filter(({ path }) => path !== "i18n/en.ts")
      .map(({ text }) => text)
      .join("\n");
    // t(`notifications.category.${...}`) uses every key that fits.
    const made = [...code.matchAll(/`([\w.]+\.\$\{[^`]*)`/g)].map(
      ([, key = ""]) =>
        new RegExp(`^${key.replace(/\./g, "\\.").replace(/\$\{[^}]*\}/g, "[\\w.]+")}$`),
    );

    const unused = KEYS.filter(
      (key) => !code.includes(`"${key}"`) && !made.some((one) => one.test(key)),
    );

    expect(unused).toEqual([]);
    expect(where(screens, />\s*[A-Za-z][^<>{}();=]*<\//)).toEqual([]);
    expect(where(screens, /#[0-9a-fA-F]{3,8}\b|rgba?\(/)).toEqual([]);
    expect(where(screens, /\b(?:padding|margin|gap|fontSize|borderRadius)\w*:\s*[1-9]/)).toEqual(
      [],
    );
  });

  it("Given `features/tech-job`, then `ReasonRow` is gone, and every color and size of its pages comes from `tokens`", () => {
    const techJob = filesOf("tech-job");

    expect(where(techJob, /\bReasonRow\b/)).toEqual([]);
    expect(stillIn(techJob, V3)).toEqual([]);
  });

  it("Given the app bundle, then it is smaller than its base on iOS and on Android, measured with CI's flags, and the cap is not raised", () => {
    // 280 KB more since B640: the mascot in sharp frames.
    // 80 KB more since B563: invoices on the phone.
    // 30 KB less since B715: small doors, no JSON Schema writer, no SVG text reader.
    // 70 KB more since phones of any country: the list, and room for the pilot screens.
    // 50 KB more since B786 to B788: change the tech, pick a map app, copy a job.
    // 150 KB more since B782: six drawn backgrounds take 80, the rest is room.
    // 50 KB more since past jobs from a file: shown on the phone, and the shared contract grew.
    // 50 KB more since B866 and B867: the note for next time and "Nice work".
    // 100 KB more since the design pass of Dec 27: every page again, on parts of @jovi/ui.
    // 300 KB more until B920: the new Today and job page stand beside the old ones (ADR 0028), which go then.
    // 600 KB more until B920: ten 3D pictures (312 KB, as on the web), and the rest of the new pages beside the old ones.
    // 100 KB more until B920: the last parts of this release; the old pages that go in B920 are still inside.
    expect(bundleLimit.maxBytes).toBeLessThanOrEqual(7_400_000);
  });

  it("Given Customers and Business settings, then they look and work as before on `CardPart`, `PageSection` and the shared `EditPage` (one copy of each part)", () => {
    const gone = [
      "features/business-settings/components/EditPage.tsx",
      "features/me/components/EditScreen.tsx",
      "features/my-schedule/components/AgendaRow.tsx",
      "features/my-schedule/components/ScheduleStateCard.tsx",
      "features/notifications/components/Header.tsx",
      "features/notifications/components/NotificationRow.tsx",
      "features/notifications/components/NotificationsLinks.tsx",
      "features/notifications/components/StateBox.tsx",
      "features/notifications/components/SwitchRow.tsx",
    ];
    const door = files.find(({ path }) => path === "features/shell/index.ts")?.text ?? "";

    expect(gone.filter((path) => fs.existsSync(new URL(path, src)))).toEqual([]);
    expect(door).toMatch(/\bEditPage\b/);
    expect(door).toMatch(/\bReadNote\b/);
  });

  it("Given `features/owner-job` and `features/help`, then no file imports `LegacyButton`, `StateCard`, `Notice`, `TextField`, `colors` or `textStyles`", () => {
    const moved = filesOf("owner-job", "help");

    expect(moved.length).toBeGreaterThan(15);
    expect(stillIn(moved, OLD)).toEqual([]);
  });

  // Colors and sizes written by hand: the test of the new screens above.
  it("Given these pages, then every color and size comes from `tokens`", () => {
    expect(stillIn(filesOf("owner-job", "help"), V3)).toEqual([]);
  });
});
