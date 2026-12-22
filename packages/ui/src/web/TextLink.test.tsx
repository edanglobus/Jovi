// B449, spec 2026-12-22-2330-log-in-v4: blue words inside a line, a place to go or a small action.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TextLink } from "./index";

describe("@jovi/ui/web TextLink", () => {
  it("Given TextLink with href, then it is a link; with onClick alone, then a button that never sends a form", () => {
    const link = renderToStaticMarkup(<TextLink href="/create-account">Create</TextLink>);
    expect(link).toMatch(/^<a [^>]*href="\/create-account"[^>]*>Create<\/a>$/);
    expect(link).toContain("text-text-link");

    const button = renderToStaticMarkup(<TextLink onClick={() => undefined}>Forgot?</TextLink>);
    expect(button).toMatch(/^<button [^>]*type="button"[^>]*>Forgot\?<\/button>$/);
  });
});
