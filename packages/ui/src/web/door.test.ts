// B341: the web door's shape, and what its files may import.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as door from "./index";

const here = new URL(".", import.meta.url).pathname;
const pkg = JSON.parse(readFileSync(join(here, "../../package.json"), "utf8")) as {
  exports: Record<string, string>;
};

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

/** Every `from "x"` / `import "x"` target of the door's code files. */
function importsOf(file: string): string[] {
  const code = readFileSync(file, "utf8");
  return [...code.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1] ?? "");
}

describe("@jovi/ui/web door", () => {
  it("Given @jovi/ui/web, when imported, then it exports cn, and package.json exports ./web and ./web/styles.css", () => {
    expect(typeof door.cn).toBe("function");
    expect(pkg.exports["./web"]).toBe("./src/web/index.ts");
    expect(pkg.exports["./web/styles.css"]).toBe("./src/web/styles.css");
  });

  it("Given any file in packages/ui/src/web/, then it imports no @/ alias and nothing from React Native, Expo or the native components", () => {
    const code = filesUnder(here).filter((file) => /\.(ts|tsx|css)$/.test(file));
    expect(code.length).toBeGreaterThan(0);
    for (const file of code) {
      for (const target of importsOf(file)) {
        expect(target, file).not.toMatch(/^@\//);
        expect(target, file).not.toMatch(/^(react-native|@react-native\/|expo|@expo\/)/);
        expect(target, file).not.toMatch(/^\.\.\/(components|foundations|tokens)/);
      }
    }
  });
  it("Given @jovi/ui/web, then it exports Button, Badge, Input, Checkbox, Avatar, Segmented and Card, and each has a Web/<Name> story file next to it", () => {
    for (const name of ["Button", "Badge", "Input", "Checkbox", "Avatar", "Segmented", "Card"]) {
      expect(typeof (door as Record<string, unknown>)[name], name).toBe("function");
      const story = readFileSync(join(here, `${name}.stories.tsx`), "utf8");
      expect(story, name).toContain(`title: "Web/${name}"`);
    }
  });
  it("Given @jovi/ui/web, then it exports DataTable, Dialog, Drawer, Menu, ToastProvider, useToast and EmptyState, and each has a Web/<Name> story file next to it (Toast for the toast pair)", () => {
    for (const name of [
      "DataTable",
      "Dialog",
      "Drawer",
      "Menu",
      "ToastProvider",
      "useToast",
      "EmptyState",
    ]) {
      expect(typeof (door as Record<string, unknown>)[name], name).toBe("function");
    }
    for (const name of ["DataTable", "Dialog", "Drawer", "Menu", "Toast", "EmptyState"]) {
      const story = readFileSync(join(here, `${name}.stories.tsx`), "utf8");
      expect(story, name).toContain(`title: "Web/${name}"`);
    }
  });

  // Spec: agent-os/specs/2026-12-22-0800-web-shell-v4 (Door).
  it("Given @jovi/ui/web, then it exports NavItem, Sidebar, SidebarCard, Logo and PageHeader, and each has a Web/<Name> story file next to it", () => {
    for (const name of ["NavItem", "Sidebar", "SidebarCard", "Logo", "PageHeader"]) {
      expect(typeof (door as Record<string, unknown>)[name], name).toBe("function");
      const story = readFileSync(join(here, `${name}.stories.tsx`), "utf8");
      expect(story, name).toContain(`title: "Web/${name}"`);
    }
  });

  // Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (shape.md, Look).
  it("Given @jovi/ui/web, then it exports StatStrip, GroupCard, ListRow and ButtonLink, and each has a Web/<Name> story file next to it", () => {
    for (const name of ["StatStrip", "GroupCard", "ListRow", "ButtonLink"]) {
      expect(typeof (door as Record<string, unknown>)[name], name).toBe("function");
      const story = readFileSync(join(here, `${name}.stories.tsx`), "utf8");
      expect(story, name).toContain(`title: "Web/${name}"`);
    }
  });

  // Spec: agent-os/specs/2026-12-22-2330-log-in-v4.
  it("Given @jovi/ui/web, then it exports FormPage, PhonePreview, PasswordInput, CodeInput, TextLink and FormNote, and each has a Web/<Name> story file next to it", () => {
    for (const name of [
      "FormPage",
      "PhonePreview",
      "PasswordInput",
      "CodeInput",
      "TextLink",
      "FormNote",
    ]) {
      expect(typeof (door as Record<string, unknown>)[name], name).toBe("function");
      const story = readFileSync(join(here, `${name}.stories.tsx`), "utf8");
      expect(story, name).toContain(`title: "Web/${name}"`);
    }
  });

  // Spec: agent-os/specs/2026-12-22-2012-web-money-insights-v4 (shape.md, Part 2).
  it("Given @jovi/ui/web, then it exports ChartCard, BarList and ColumnChart, and each has a Web/<Name> story file next to it", () => {
    for (const name of ["ChartCard", "BarList", "ColumnChart"]) {
      expect(typeof (door as Record<string, unknown>)[name], name).toBe("function");
      const story = readFileSync(join(here, `${name}.stories.tsx`), "utf8");
      expect(story, name).toContain(`title: "Web/${name}"`);
    }
  });

  // Spec: agent-os/specs/2026-12-23-0012-web-insights (Shared parts).
  it.each(["RunningChart", "HeatGrid", "SplitBar"])(
    "Given `RunningChart`, `HeatGrid` and `SplitBar`, then `@jovi/ui/web` exports each, with a story next to it: %s",
    (name) => {
      const stories = filesUnder(here).filter((file) => file.endsWith(`/${name}.stories.tsx`));

      expect((door as Record<string, unknown>)[name]).toBeTypeOf("function");
      expect(stories).toHaveLength(1);
      expect(readFileSync(stories[0] as string, "utf8")).toContain(`title: "Web/${name}"`);
    },
  );

  // Spec: agent-os/specs/2026-12-23-0045-web-invite-form-panel (packages/ui).
  it("Given @jovi/ui/web, then it exports DrawerActions beside the other Drawer parts", () => {
    expect((door as Record<string, unknown>).DrawerActions).toBeTypeOf("function");
  });
});
