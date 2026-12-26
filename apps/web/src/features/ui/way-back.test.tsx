// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B673). These links stand on
// the color at the top of a page, where the link blue is too weak to read.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BackLink, JobsLink } from ".";

describe("the way back over a page's title", () => {
  it("Given any background, then the way back is a link in the text color, never the link blue", () => {
    const out = renderToStaticMarkup(<BackLink href="/money" label="Money" />);

    expect(out).toMatch(/<a [^>]*href="\/money"/);
    expect(out).toContain("Money");
    expect(out).toContain("text-text-secondary");
    expect(out).not.toContain("text-text-link");
  });

  it("Given Jobs before a job's number, then it has a line under it, as its color alone does not say it is a link", () => {
    const out = renderToStaticMarkup(<JobsLink />);

    expect(out).toMatch(/<a [^>]*href="\/jobs"/);
    expect(out).toContain("var(--color-text-primary)");
    expect(out).toContain("text-decoration:underline");
    expect(out).not.toContain("--color-text-link");
  });
});
