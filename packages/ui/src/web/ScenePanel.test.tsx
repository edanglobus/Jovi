// B545, spec 2026-12-23-1555-bax-character: one straight line over the picture beside log in.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ScenePanel } from "./index";

describe("@jovi/ui/web ScenePanel", () => {
  it("Given ScenePanel, then its title is on one line, over its picture", () => {
    const out = renderToStaticMarkup(
      <ScenePanel title="See what needs you">
        <b>Scene</b>
      </ScenePanel>,
    );

    expect(out).toMatch(/<p class="[^"]*whitespace-nowrap[^"]*">See what needs you<\/p>/);
    expect(out.indexOf("Scene")).toBeGreaterThan(out.indexOf("See what"));
  });
});
