// B340: the web door's Icon (Lucide behind the shared name map).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";
import { Icon } from "./index";

const require = createRequire(import.meta.url);
const stylesPath = new URL("./styles.css", import.meta.url).pathname;

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("@jovi/ui/web Icon", () => {
  it('Given <Icon name="home" />, then it renders Lucide\'s house SVG at 20 px with a 2 px stroke, currentColor and aria-hidden', () => {
    const svg = html(<Icon name="home" />);
    expect(svg).toContain("lucide-house");
    expect(svg).toContain('width="20"');
    expect(svg).toContain('height="20"');
    expect(svg).toContain('stroke-width="2"');
    expect(svg).toContain('stroke="currentColor"');
    expect(svg).toContain('aria-hidden="true"');
  });

  it('Given size={16} and color="var(--color-accent)", then the SVG is 16 px in that color', () => {
    const svg = html(<Icon name="info" size={16} color="var(--color-accent)" />);
    expect(svg).toContain('width="16"');
    expect(svg).toContain('stroke="var(--color-accent)"');
  });

  it("Given chevron-back, chevron-forward or undo, then the SVG has rtl:-scale-x-100; given home, then it has not", () => {
    for (const name of ["chevron-back", "chevron-forward", "undo"] as const) {
      expect(html(<Icon name={name} />), name).toContain("rtl:-scale-x-100");
    }
    expect(html(<Icon name="home" />)).not.toContain("rtl:");
  });

  it("Given styles.css compiled with the web door's own files, then it holds the rtl:-scale-x-100 rule", async () => {
    const compiler = await compile(readFileSync(stylesPath, "utf8"), {
      base: dirname(stylesPath),
      loadStylesheet: async (id, base) => {
        const path = require.resolve(id, { paths: [base] });
        return { path, base: dirname(path), content: readFileSync(path, "utf8") };
      },
    });
    const source = readFileSync(new URL("./Icon.tsx", import.meta.url).pathname, "utf8");
    const candidates = [...source.matchAll(/[\w:-]+/g)].map((m) => m[0]);
    const css = compiler.build(candidates);
    expect(css).toContain(".rtl\\:-scale-x-100");
    expect(css).toMatch(/:dir\(rtl\)/);
  });
});
