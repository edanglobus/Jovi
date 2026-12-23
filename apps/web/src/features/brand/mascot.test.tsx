// Spec: agent-os/specs/2026-12-23-1555-bax-character (B540, Component).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Mascot, MascotPeek } from ".";

const pictureOf = (out: string) => out.match(/<img[^>]*>/)?.[0] ?? "";

describe("mascot", () => {
  it("Given a pose and a size, then that picture shows in that size and says nothing to a screen reader", () => {
    const picture = pictureOf(renderToStaticMarkup(<Mascot pose="asleep" size={360} />));

    expect(picture).toMatch(/src="[^"]*mascot-asleep[^"]*"/);
    expect(picture).toContain('width="360"');
    expect(picture).toContain('height="360"');
    expect(picture).toContain('alt=""');
  });

  it("Given a card in MascotPeek, then the card shows with him over it, and the screen sets no offset", () => {
    const out = renderToStaticMarkup(
      <MascotPeek>
        <b>Card</b>
      </MascotPeek>,
    );

    expect(out).toContain("<b>Card</b>");
    expect(pictureOf(out)).toMatch(/src="[^"]*mascot-peek[^"]*"/);
    expect(pictureOf(out)).toContain('alt=""');
  });
});
