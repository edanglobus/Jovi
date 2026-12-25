// Spec: agent-os/specs/2026-12-25-1946-phone-insights-cards (B593): what writes `openapi.yaml` is left out of the phone app.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const mobile = join(root, "apps/mobile");
const DOOR = "packages/shared/src/index.ts";
const WRITER = "packages/shared/src/contract/openapi.ts";
const ASKED = "./contract/openapi";

// Uniwind reads `cssEntryFile` from the folder Metro runs in.
process.chdir(mobile);

/** What the phone's Metro config gives `originModulePath` for `name`; "as before": it changes nothing. */
function phoneResolve(originModulePath, name, platform) {
  const loaded = createRequire(join(mobile, "package.json"))(join(mobile, "metro.config.js"));
  const { resolver } = loaded.default ?? loaded;
  const context = { originModulePath, resolveRequest: () => "as before" };
  return resolver.resolveRequest(context, name, platform);
}

/** Every TypeScript file that can reach the phone, without the tests. */
const phoneCode = () =>
  ["apps/mobile/src", "packages/ui/src", "packages/shared/src"].flatMap((source) =>
    readdirSync(join(root, source), { recursive: true })
      .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
      .map((path) => join(source, path)),
  );

describe("the API's document on the phone (B593)", () => {
  it("Given the phone's Metro config, when `@jovi/shared` asks for `./contract/openapi`, then the phone gets nothing; another package's file of that name still comes", () => {
    const shared = join(root, DOOR);
    const others = [
      "/app/node_modules/maker/src/index.ts",
      // A name that only ends like ours.
      "/app/node_modules/other-shared/src/index.ts",
    ];

    // The name the door uses today, or the cut does nothing.
    assert.ok(readFileSync(shared, "utf8").includes(`from "${ASKED}"`));
    for (const platform of ["ios", "android"]) {
      for (const other of others) {
        assert.equal(phoneResolve(other, ASKED, platform), "as before", other);
      }
      assert.equal(phoneResolve(shared, "./contract/route", platform), "as before");
      assert.deepEqual(phoneResolve(shared, ASKED, platform), { type: "empty" }, platform);
    }
  });

  it("Given the code of the phone, `@jovi/ui` and `@jovi/shared`, when it is scanned, then nothing calls `buildOpenApi`", () => {
    const names = (code) => /\bbuildOpenApi\b/.test(code);

    const found = phoneCode().filter((path) => names(readFileSync(join(root, path), "utf8")));

    // Only the file that has it and the door that passes it on.
    assert.deepEqual(found.sort(), [WRITER, DOOR]);
    assert.doesNotMatch(readFileSync(join(root, DOOR), "utf8"), /\bbuildOpenApi\s*\(/);
  });
});
