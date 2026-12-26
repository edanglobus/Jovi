// Spec: agent-os/specs/2026-12-19-1130-undo-arrow-icon (B271): the give-back banner on Owner job
// draws `@jovi/ui`'s `undo` icon, not `chevron-back`. The screen and the Icon story are .tsx, so
// they are checked on disk; the visual baseline (components-icon--names.png) is checked by
// `pnpm --filter @jovi/ui test:visual`.
import type { IconName } from "@jovi/ui";
import { describe, expect, it } from "vitest";

// The app has no @types/node, so type just the fs call we use.
interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const uiDir = new URL("../../../../../packages/ui/src/components/", import.meta.url);
const screenFile = new URL("screens/OwnerJobScreen.tsx", import.meta.url);

const read = (file: URL) => fs.readFileSync(file, "utf8");

// The banner block: from `view.givenBack ? (` to the `) : null}` that closes it.
function bannerOf(screen: string) {
  const start = screen.indexOf("{view.givenBack ? (");
  if (start < 0) throw new Error("no given-back banner on Owner job");
  const rest = screen.slice(start);
  return rest.slice(0, rest.indexOf(") : null}"));
}

describe("Undo arrow icon, @jovi/ui (B271)", () => {
  it("Given `Icon` with name `undo`, when it is typed, then `undo` is an accepted `IconName` (typecheck)", () => {
    const name: IconName = "undo";

    // B340: names live in the shared map both doors use; `undo` is Lucide's undo-2.
    const nameMap = read(new URL("../icons/names.ts", uiDir));

    expect(name).toBe("undo");
    expect(nameMap).toMatch(/\bundo: \{ lucide: "undo-2", mirror: true \}/);
  });

  it("Given the Icon `Names` story, when it renders, then it shows the `undo` arrow as drawn in Figma `Icon/undo`, head to the start side (visual baseline `components-icon--names.png`)", () => {
    const story = read(new URL("Icon.stories.tsx", uiDir));

    const names = story.slice(story.indexOf("export const Names"));

    expect(names).toMatch(/<Icon name="undo"/);
    expect(names).toMatch(/<Icon name="info"/);
  });
});

describe("Undo arrow icon, phone owner (B271)", () => {
  it("Given a given-back job, when Owner job shows the banner, then its icon is `undo` in the warning tone, not `chevron-back`", () => {
    const screen = read(screenFile);

    const banner = bannerOf(screen);

    // The v4 warning token since B643; its value is checked on the page (owner-job-page.test.ts).
    expect(banner).toMatch(/<Icon name="undo" color=\{[\w.]*status\.warning\} \/>/);
    expect(banner).not.toContain("chevron-back");
  });
});

describe("Undo arrow icon, permissions (B271)", () => {
  it("No change: the banner still shows only to whoever may read the job detail (`job.view_all`), as B198 tests", () => {
    const screen = read(screenFile);

    const banner = bannerOf(screen);

    // The banner draws only from the job detail's `givenBack` (which the API gates by
    // `job.view_all`, B198's job-detail.routes.test.ts); it reads no other data.
    expect(screen.match(/view\.givenBack \?/g)).toHaveLength(1);
    expect(banner).toMatch(/view\.givenBack\.title/);
    expect(banner).toMatch(/view\.givenBack\.line/);
  });
});
