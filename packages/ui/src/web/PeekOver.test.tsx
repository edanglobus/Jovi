// B540, spec 2026-12-23-1555-bax-character: a picture looking over a card's edge. The gap itself is
// seen in the story's screenshot.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PeekOver } from "./index";

describe("@jovi/ui/web PeekOver", () => {
  const out = renderToStaticMarkup(
    <PeekOver src="/peek.webp" size={300} top={0.2} edge={0.5}>
      <b>Card</b>
    </PeekOver>,
  );
  const picture = out.match(/<img[^>]*>/)?.[0] ?? "";

  it("Given a card, then it shows with the picture over it, silent and with no click of its own", () => {
    expect(out).toContain("<b>Card</b>");
    expect(picture).toContain('src="/peek.webp"');
    expect(picture).toContain('alt=""');
    expect(picture).toContain("pointer-events-none");
  });

  it("Given the figure's start and cut, then the room over the card and the picture's place both come from them", () => {
    expect(out).toContain("--peek-top:0.2");
    expect(out).toContain("--peek-edge:0.5");
    expect(out).toContain("pt-[calc(var(--peek)*(var(--peek-edge)-var(--peek-top)))]");
    expect(picture).toContain("top-[calc(var(--peek)*var(--peek-top)*-1)]");
  });
});
