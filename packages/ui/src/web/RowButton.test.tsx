// B1025, spec 2027-01-02-0810-row-button.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RowButton } from "./index";

describe("@jovi/ui/web RowButton", () => {
  it("Given RowButton, then it is a button with a line, an icon and its word; with href, then a link", () => {
    const button = renderToStaticMarkup(<RowButton onClick={() => undefined}>Change</RowButton>);
    const link = renderToStaticMarkup(<RowButton href="/team">Edit</RowButton>);

    expect(button).toMatch(
      /^<button [^>]*type="button"[^>]*><svg.*<\/svg><span[^>]*>Change<\/span><\/button>$/,
    );
    expect(button).toContain("border-border-strong");
    // The words are ink, not the blue of a link.
    expect(button).not.toContain("text-text-link");
    expect(link).toMatch(/^<a [^>]*href="\/team"[^>]*><svg.*<\/svg><span[^>]*>Edit<\/span><\/a>$/);
  });
});
