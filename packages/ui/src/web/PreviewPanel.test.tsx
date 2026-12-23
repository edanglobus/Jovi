// B322, spec 2026-12-23-0044-web-setup-first-steps (New and moved parts): the warm panel of
// setup, and the phone drawn in it.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PhoneFrame, PreviewPanel } from "./index";

describe("@jovi/ui/web PreviewPanel", () => {
  it("Given PreviewPanel, then its headline is over its picture", () => {
    const out = renderToStaticMarkup(
      <PreviewPanel title="This is what your customer gets.">
        <b>Receipt</b>
      </PreviewPanel>,
    );

    expect(out).toContain("This is what your customer gets.");
    expect(out.indexOf("<b>Receipt</b>")).toBeGreaterThan(out.indexOf("This is what"));
  });

  it("Given PhoneFrame, then it holds the screen it is given", () => {
    const out = renderToStaticMarkup(
      <PhoneFrame>
        <b>New job</b>
      </PhoneFrame>,
    );

    expect(out).toContain("<b>New job</b>");
  });
});
