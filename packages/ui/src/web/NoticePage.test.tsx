// B478, spec 2026-12-22-2345-invite-channels (Join page): a page someone opens from a link.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NoticeCard, NoticePage } from "./index";

describe("@jovi/ui/web NoticePage", () => {
  it("Given a page card and a section card, then the page has one h1, and the section is an h2 with a numbered list", () => {
    const out = renderToStaticMarkup(
      <NoticePage note="Works once.">
        <NoticeCard title="Join us" body="Hello" />
        <NoticeCard heading="section" title="No app yet?" steps={["Get it", "Come back"]} />
      </NoticePage>,
    );

    expect(out).toMatch(/^<main/);
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toMatch(/<h2[^>]*>No app yet\?<\/h2>/);
    expect(out).toMatch(/<ol[^>]*><li>Get it<\/li><li>Come back<\/li><\/ol>/);
    expect(out).toContain("Works once.");
  });

  it("Given words for a computer, then a phone does not show them", () => {
    const out = renderToStaticMarkup(<NoticeCard title="Join us" wideHint="Open it on a phone" />);

    const classes = out.match(/<p class="([^"]*)">Open it on a phone/)?.[1]?.split(" ") ?? [];
    expect(classes).toContain("hidden");
    expect(classes).toContain("@min-[600px]:block");
  });
});
