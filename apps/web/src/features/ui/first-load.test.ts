// Spec: agent-os/specs/2026-12-23-0045-web-invite-form-panel (First load). Builds the web app into a
// temp folder (about 2 s) and reads which files hold the invite form; the size is the check CI runs.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { afterAll, describe, expect, it, vi } from "vitest";

const web = fileURLToPath(new URL("../../../", import.meta.url));
const check = fileURLToPath(new URL("../../../../../scripts/web-bundle.mjs", import.meta.url));
const dist = mkdtempSync(join(tmpdir(), "jovi-first-load-"));
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(dist, { recursive: true, force: true });
});

type Chunk = {
  fileName: string;
  isEntry: boolean;
  imports: string[];
  modules: Record<string, { renderedLength: number }>;
};

const FORM = ["ui/use-invite.ts", "ui/InviteBody.tsx", "ui/ShareChoices.tsx"];
/** The rules behind a page or a form: a route's search or the end of a session must not bring them (B672). */
const RULES = ["new-job/form.ts", "customers/customers.ts", "insights/insights.ts", "jobs/jobs.ts"];

/** Sentry's code (W6 of agent-os/specs/2026-12-27-1430-error-tracking). */
const LATER = ["error-tracking/sentry.ts"];

describe("the web's first load", () => {
  it("Given the web build, then the first load is under 350,000 bytes, without the form, the rules of pages not open yet and Sentry (W6)", async () => {
    // Vitest's own "test" would put React's development build in.
    vi.stubEnv("NODE_ENV", "production");
    const chunks = new Map<string, Chunk>();
    await build({
      root: web,
      configFile: join(web, "vite.config.ts"),
      mode: "production",
      logLevel: "silent",
      build: { outDir: dist, emptyOutDir: true },
      plugins: [
        {
          name: "read-chunks",
          generateBundle(_options, bundle) {
            for (const file of Object.values(bundle)) {
              if (file.type === "chunk") chunks.set(file.fileName, file as unknown as Chunk);
            }
          },
        },
      ],
    });
    const first = new Set([...chunks.values()].filter((one) => one.isEntry));
    for (const chunk of first) {
      for (const name of chunk.imports) {
        const next = chunks.get(name);
        if (next) first.add(next);
      }
    }
    const holds = (all: Iterable<Chunk>, file: string) =>
      [...all].some((chunk) =>
        Object.entries(chunk.modules).some(
          ([id, { renderedLength }]) => renderedLength > 0 && id.endsWith(`/features/${file}`),
        ),
      );

    const size = spawnSync(process.execPath, [check, dist], { encoding: "utf8" });

    expect(first.size).toBeGreaterThan(0);
    expect(size.status, size.stdout + size.stderr).toBe(0);
    expect([...FORM, ...RULES, ...LATER].filter((file) => holds(first, file))).toEqual([]);
    expect([...FORM, ...RULES, ...LATER].filter((file) => !holds(chunks.values(), file))).toEqual(
      [],
    );
  }, 60_000);
});
