// Spec: agent-os/specs/2026-12-22-2011-phone-primitives (Today's screens): the old button is
// LegacyButton. A screen that already moved to the new Button (B351-B354) is fine here.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../apps/mobile/src", import.meta.url));
// The old button takes its text as `label`, the new one as children. `=>` is not the tag's end.
const OLD_BUTTON = /<Button\b(?:=>|[^>])*?\slabel=/;

/** What a file imports from @jovi/ui: `LegacyButton as Button`, `Card`, ... */
function fromUi(code) {
  const imports = code.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"@jovi\/ui"/g);
  return [...imports].flatMap(([, names]) =>
    names.split(",").map((name) => name.trim().replace(/^type\s+/, "")),
  );
}

test("given apps/mobile/src, then every use of the old button imports LegacyButton", () => {
  const files = readdirSync(src, { recursive: true }).filter((path) => /\.tsx?$/.test(path));
  const code = files.map((path) => [path, readFileSync(join(src, path), "utf8")]);
  const users = code.filter(([, text]) => OLD_BUTTON.test(text));

  const wrong = users.filter(([, text]) => !fromUi(text).includes("LegacyButton as Button"));
  const oldTypes = code.filter(([, text]) => /"(accent|tinted|ghost|outline)"/.test(text));
  const wrongTypes = oldTypes.filter(([, text]) =>
    fromUi(text).some((name) => /^Button(Variant|Size|Props)$/.test(name)),
  );

  assert.deepEqual(
    [...wrong, ...wrongTypes].map(([path]) => path),
    [],
  );
});
