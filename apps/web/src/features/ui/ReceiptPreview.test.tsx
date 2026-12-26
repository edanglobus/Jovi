// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672). The preview is a picture of
// the customer's page, and that page is always light.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LogoTile, ReceiptPreview } from ".";

const LIGHT = 'data-look="light"';
const LOGO = "https://example.com/logo.png";

/** The opening tag that holds this text. */
const tagWith = (html: string, text: string) =>
  html.match(/<[a-z][^>]*>/g)?.find((tag) => tag.includes(text)) ?? "";

describe("customer pictures in Dark (B672)", () => {
  it.each([false, true])(
    "Given Dark, when the receipt preview shows (whole: %s), then it is light, as the customer's receipt is",
    (isWhole) => {
      const html = renderToStaticMarkup(
        <ReceiptPreview
          name="Bright Home Services"
          phone="(214) 555-0142"
          logoUrl={null}
          timeZone="America/Chicago"
          isWhole={isWhole}
        />,
      );

      expect(tagWith(html, 'class="receipt"')).toContain(LIGHT);
    },
  );

  it("Given Dark, when a logo with a clear background shows, then it is on a light plate; initials follow the look", () => {
    const logo = renderToStaticMarkup(<LogoTile url={LOGO} name="Bright Home" />);
    const initials = renderToStaticMarkup(<LogoTile url={undefined} name="Bright Home" />);

    expect(logo).toContain(LOGO);
    expect(logo).toContain(LIGHT);
    expect(initials).not.toContain("data-look");
  });
});
