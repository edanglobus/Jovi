// B340: one icon name map for both doors, each door tree-shaken. `circle-check`: B330.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { jobTypeIcons, tradePacks } from "@jovi/shared";
import { build } from "vite";
import { describe, expect, it } from "vitest";
import { JOB_TYPE_ICONS } from "./job-type-names";
import { ICON_SIZE, ICONS, type IconName, mirrors } from "./names";

const src = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(src, path), "utf8");

/** Trade and job type icons (B471, spec 2026-12-23-0043-trade-packs): name -> Lucide file. */
const TRADE_ICONS = {
  droplets: "droplets",
  faucet: "faucet",
  toilet: "toilet",
  flame: "flame",
  zap: "zap",
  plug: "plug",
  lightbulb: "lightbulb",
  fan: "fan",
  "air-vent": "air-vent",
  snowflake: "snowflake",
  thermometer: "thermometer",
  garage: "warehouse",
  washer: "washing-machine",
  fridge: "refrigerator",
  stove: "cooking-pot",
  microwave: "microwave",
  car: "car",
  building: "building",
  key: "key-round",
  lock: "lock",
  "car-key": "key-square",
  safe: "vault",
  wrench: "wrench",
  tag: "tag",
  megaphone: "megaphone",
};

const NAMES = [
  "home",
  "calendar",
  "list",
  "list-checks",
  "users",
  "user-plus",
  "user",
  "wallet",
  "chart",
  "settings",
  "chevron-back",
  "chevron-forward",
  "info",
  "warning",
  "check",
  "circle-check",
  "wifi-off",
  "x",
  "plus",
  "receipt",
  "minus",
  "search",
  "sliders",
  "download",
  "bell",
  "sparkle",
  "bookmark",
  "undo",
  "more",
  "more-vertical",
  "briefcase",
  "menu",
  "message",
  "phone",
  "map",
  "directions",
  "arrow-up-right",
  "camera",
  "chat",
  "mail",
  "link",
  "clock",
  "copy",
  "pencil",
  "swap",
];

/** Folder of a package's ESM icon files, as installed for packages/ui. */
function iconDir(pkg: string): string {
  return join(src, "../node_modules", pkg, "dist/esm/icons");
}

/** `import X from "<pkg>/icons/<file>"` lines of a door's Icon file: file -> local name. */
function iconImports(code: string, pkg: string): Map<string, string> {
  const found = new Map<string, string>();
  const re = new RegExp(`import\\s+(\\w+)\\s+from\\s+["']${pkg}/icons/([\\w-]+)["']`, "g");
  for (const m of code.matchAll(re)) found.set(m[2] ?? "", m[1] ?? "");
  return found;
}

const DOORS = [
  { file: "web/Icon.tsx", pkg: "lucide-react" },
  { file: "components/Icon.tsx", pkg: "lucide-react-native" },
];

type IconMap = Record<string, { lucide: string }>;

/** Each file that draws icons, with the whole map it draws. The phone's Icon draws both (B471). */
const GLYPH_FILES: { file: string; pkg: string; icons: IconMap }[] = [
  { file: "web/Icon.tsx", pkg: "lucide-react", icons: ICONS },
  { file: "web/JobTypeIcon.tsx", pkg: "lucide-react", icons: JOB_TYPE_ICONS },
  {
    file: "components/Icon.tsx",
    pkg: "lucide-react-native",
    icons: { ...ICONS, ...JOB_TYPE_ICONS },
  },
];

const filesOf = (icons: IconMap) =>
  [...new Set(Object.values(icons).map((icon) => icon.lucide))].sort();

describe("icon name map", () => {
  it("Given the name map, then it has exactly these names, each with a Lucide file in both lucide-react and lucide-react-native", () => {
    expect(Object.keys(ICONS).sort()).toEqual([...NAMES].sort());
    for (const name of Object.keys(ICONS) as IconName[]) {
      for (const { pkg } of DOORS) {
        expect(existsSync(join(iconDir(pkg), `${ICONS[name].lucide}.mjs`)), `${pkg} ${name}`).toBe(
          true,
        );
      }
    }
    expect(ICON_SIZE).toBe(20);
    const mirrored = (Object.keys(ICONS) as IconName[]).filter(mirrors);
    expect(mirrored.sort()).toEqual(["chevron-back", "chevron-forward", "undo"]);
  });

  // Spec: agent-os/specs/2026-12-23-0045-web-invite-form-panel (packages/ui).
  it("Given the ways to send an invite, then `chat`, `mail` and `link` are a round message, an envelope and a chain", () => {
    const icons: Record<string, { lucide: string } | undefined> = ICONS;

    const files = ["chat", "mail", "link"].map((name) => icons[name]?.lucide);

    expect(files).toEqual(["message-circle", "mail", "link"]);
  });

  it("Given @jovi/ui/web, then it exports JobTypeIcon from its own file", () => {
    expect(read("web/index.ts")).toContain(
      'export { JobTypeIcon, type JobTypeIconName } from "./JobTypeIcon"',
    );
  });

  it("Given @jovi/ui and @jovi/ui/web, then both export Icon, IconName and IconProps from the same name map", () => {
    for (const door of ["index.ts", "web/index.ts"]) {
      expect(read(door), door).toMatch(
        /export \{ Icon, type IconName, type IconProps \} from "\.\/(components\/|)Icon"/,
      );
    }
    for (const { file } of DOORS) {
      expect(read(file), file).toMatch(/from "\.\.\/icons\/names"/);
      expect(read(file), file).toMatch(/export type \{ IconName, IconProps \}/);
      expect(read(file), file).toMatch(
        /export function Icon\(\{\s*name,\s*size = ICON_SIZE,\s*color/,
      );
    }
  });
});

describe("trade and job type icons (B471)", () => {
  it("Given every pack icon and every job type icon, then each is a name in JOB_TYPE_ICONS, so the phone and the web can draw it", () => {
    const packs = Object.values(tradePacks) as { icon?: string; jobTypes: { icon: string }[] }[];
    const used = packs.flatMap((pack) => [pack.icon, ...pack.jobTypes.map((type) => type.icon)]);

    const unknown = [...used, ...jobTypeIcons].filter(
      (icon) => !Object.hasOwn(JOB_TYPE_ICONS, icon ?? ""),
    );

    expect([...new Set(unknown)]).toEqual([]);
  });

  it("Given the name map, then each new name has a Lucide file in both packages and an import in the phone Icon.tsx and the web JobTypeIcon.tsx", () => {
    const files = Object.entries(JOB_TYPE_ICONS).map(([name, { lucide }]) => [name, lucide]);

    expect(Object.fromEntries(files)).toEqual({ ...TRADE_ICONS, home: "house", more: "ellipsis" });
    // A name in both maps is the same icon in both.
    expect({ ...ICONS, ...JOB_TYPE_ICONS }).toEqual({ ...JOB_TYPE_ICONS, ...ICONS });
    for (const { file, pkg } of GLYPH_FILES.filter(({ icons }) => icons !== ICONS)) {
      const imports = iconImports(read(file), pkg);
      for (const lucide of Object.values(TRADE_ICONS)) {
        expect(existsSync(join(iconDir(pkg), `${lucide}.mjs`)), `${pkg} ${lucide}`).toBe(true);
        expect(imports.has(lucide), `${file} ${lucide}`).toBe(true);
      }
    }
  });
});

/** Lucide icons in the build of a source file, or of only `names` taken from it. */
async function shippedIcons(file: string, names?: string[]): Promise<string[]> {
  const path = join(src, file);
  const entry = join(src, "names-test-entry.ts"); // Not a file: the plugin below gives its code.
  const out = await build({
    configFile: false,
    logLevel: "silent",
    plugins: names
      ? [
          {
            name: "entry",
            enforce: "pre",
            resolveId: (id) => (id === entry ? id : null),
            load: (id) =>
              id === entry ? `export { ${names.join(", ")} } from ${JSON.stringify(path)};` : null,
          },
        ]
      : [],
    build: {
      write: false,
      minify: false,
      lib: { entry: names ? entry : path, formats: ["es"], fileName: "icon" },
      rolldownOptions: { external: ["react", "react/jsx-runtime"] },
    },
  });
  const outputs = (Array.isArray(out) ? out : [out]).flatMap((o) =>
    "output" in o ? o.output : [],
  );
  const code = outputs.map((chunk) => ("code" in chunk ? chunk.code : "")).join("\n");
  return [...code.matchAll(/__iconData[\w$]*\s*=\s*\{\s*name:\s*"([\w-]+)"/g)]
    .map((m) => m[1] ?? "")
    .sort();
}

describe("icons are tree-shaken", () => {
  it("Given the web and phone Icon files, then each imports every mapped icon from its own file, one import per name, never the package root or import *", () => {
    for (const { file, pkg, icons } of GLYPH_FILES) {
      const code = read(file);
      const imports = iconImports(code, pkg);
      expect([...imports.keys()].sort(), file).toEqual(filesOf(icons));
      // Only types may come from the package root (erased at build).
      expect(code, file).not.toMatch(
        new RegExp(`import\\s+(?!type\\b)[^;]*from\\s+["']${pkg}["']`),
      );
      expect(code, file).not.toMatch(/import\s+\*\s+as/);
      // Each name points at the component imported from its own Lucide file.
      for (const [name, { lucide }] of Object.entries(icons)) {
        const local = imports.get(lucide);
        expect(code, `${file} ${name}`).toMatch(new RegExp(`["']?${name}["']?: ${local},`));
      }
    }
  });

  it("Given the web door's Icon built by Vite, then the output holds exactly the mapped Lucide icons and no other", async () => {
    expect(await shippedIcons("web/Icon.tsx")).toEqual(filesOf(ICONS));
    expect(await shippedIcons("web/JobTypeIcon.tsx")).toEqual(filesOf(JOB_TYPE_ICONS));
  }, 60_000);

  it("Given the web's Icon, when it is built, then it ships none of the new icons, so they stay out of the first load (B471)", async () => {
    // Through the door, as the app imports it.
    const shipped = await shippedIcons("web/index.ts", ["Icon"]);

    expect(shipped.filter((lucide) => Object.values(TRADE_ICONS).includes(lucide))).toEqual([]);
    expect(shipped).toEqual(filesOf(ICONS));
  }, 60_000);
});

describe("phone package", () => {
  it("Given apps/mobile, then react-native-svg is a dependency at the version Expo SDK 58 names, and @jovi/ui lists it as an optional peer", () => {
    const mobile = join(src, "../../../apps/mobile");
    const app = JSON.parse(readFileSync(join(mobile, "package.json"), "utf8"));
    const expoDir = dirname(
      createRequire(join(mobile, "package.json")).resolve("expo/package.json"),
    );
    const bundled = JSON.parse(readFileSync(join(expoDir, "bundledNativeModules.json"), "utf8"));
    expect(app.dependencies["react-native-svg"]).toBe(bundled["react-native-svg"]);
    const ui = JSON.parse(readFileSync(join(src, "../package.json"), "utf8"));
    expect(ui.peerDependencies["react-native-svg"]).toBeDefined();
    expect(ui.peerDependenciesMeta["react-native-svg"]).toEqual({ optional: true });
    expect(ui.dependencies["lucide-react"]).toBeDefined();
    expect(ui.dependencies["lucide-react-native"]).toBeDefined();
  });
});
