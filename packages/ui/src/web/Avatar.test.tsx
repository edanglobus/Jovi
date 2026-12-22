// B342: the web Avatar (Figma 287:36): initials on a soft tint per person.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Avatar } from "./index";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const tintOf = (out: string) => out.match(/bg-(status-\w+-bg|bg-selected)/)?.[0];

describe("@jovi/ui/web Avatar", () => {
  it('Given name="Dana Rosen", then it shows DR, has role="img" and aria-label="Dana Rosen"', () => {
    const out = html(<Avatar name="Dana Rosen" />);
    expect(out).toContain('role="img"');
    expect(out).toContain('aria-label="Dana Rosen"');
    expect(out).toMatch(/>DR</);
    expect(out).toContain("rounded-full");
  });

  it("Given a one-word name, then one letter; given sizes sm, md and lg, then 24, 32 and 40 px", () => {
    expect(html(<Avatar name="dana" />)).toMatch(/>D</);
    expect(html(<Avatar name="  Dana   Lee Rosen " />)).toMatch(/>DL</);
    expect(html(<Avatar name="Dana" size="sm" />)).toContain("size-6");
    expect(html(<Avatar name="Dana" />)).toContain("size-8");
    expect(html(<Avatar name="Dana" size="lg" />)).toContain("size-10");
  });

  it("Given the same name twice, then the same tint; given many names, then more than one tint", () => {
    expect(tintOf(html(<Avatar name="Dana Rosen" />))).toBeTruthy();
    expect(tintOf(html(<Avatar name="Dana Rosen" />))).toBe(
      tintOf(html(<Avatar name="Dana Rosen" />)),
    );
    const names = ["Dana Rosen", "Avi Cohen", "Maya Levi", "Tom Ben", "Noa Katz", "Eli Mor"];
    const tints = new Set(names.map((name) => tintOf(html(<Avatar name={name} />))));
    expect(tints.size).toBeGreaterThan(1);
  });
});
