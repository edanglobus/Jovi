// B322, spec 2026-12-23-0044-web-setup-first-steps (New and moved parts): the warm panel of log in and
// setup, and the phone drawn in it.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PhoneFrame, PhonePreview, PreviewPanel } from "./index";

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

  it("Given PhonePreview, then it is drawn on the same panel, so log in looks the same", () => {
    const boxOf = (out: string) => out.match(/^<div class="([^"]*)"><p class="([^"]*)"/)?.slice(1);

    const panel = boxOf(renderToStaticMarkup(<PreviewPanel title="Hi">x</PreviewPanel>));
    const phone = boxOf(
      renderToStaticMarkup(<PhonePreview title="Hi" src="/a.webp" width={4} height={9} />),
    );

    expect(panel).toBeDefined();
    expect(panel).toEqual(phone);
    expect(panel?.[0]).toContain("bg-bg-selected");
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
