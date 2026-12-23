// B449, spec 2026-12-22-2330-log-in-v4: a headline over a picture of the phone app.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PhonePreview } from "./index";

describe("@jovi/ui/web PhonePreview", () => {
  it("Given PhonePreview, then its picture has an empty alt and loads lazily", () => {
    const out = renderToStaticMarkup(
      <PhonePreview title="See what needs you" src="/today.webp" width={438} height={924} />,
    );

    expect(out).toContain("See what needs you");
    const picture = out.match(/<img[^>]*>/)?.[0] ?? "";
    expect(picture).toContain('src="/today.webp"');
    expect(picture).toContain('alt=""');
    expect(picture).toContain('loading="lazy"');
    // Its size is known before it loads, so nothing jumps.
    expect(picture).toContain('width="438"');
    expect(picture).toContain('height="924"');
  });

  it("Given `beside`, then it shows after the phone, so it stands in front of it", () => {
    const out = renderToStaticMarkup(
      <PhonePreview title="Hi" src="/today.webp" width={438} height={924} beside={<b>Him</b>} />,
    );

    expect(out.indexOf("Him")).toBeGreaterThan(out.indexOf("/today.webp"));
  });
});
