// Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (shape.md, Look): Button's look on a link.
import type { AnchorHTMLAttributes } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, ButtonLink } from "./index";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const classOf = (out: string) => (out.match(/class="([^"]*)"/)?.[1] ?? "").split(" ").sort();

/** A stand-in for the app's router link: marks itself so the test can see it was used. */
function FakeRouterLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a data-router-link="" {...props} />;
}

describe("@jovi/ui/web ButtonLink", () => {
  it("Given `href`, `variant` and `size`, then it is an <a> with the Button's classes and no underline", () => {
    for (const variant of ["primary", "secondary", "tertiary", "destructive"] as const) {
      const link = html(
        <ButtonLink href="/jobs" variant={variant} size="sm">
          Review
        </ButtonLink>,
      );
      const button = html(
        <Button variant={variant} size="sm">
          Review
        </Button>,
      );

      expect(link).toMatch(/^<a\b[^>]*href="\/jobs"/);
      expect(link).toContain(">Review</a>");
      expect(classOf(link), variant).toEqual([...classOf(button), "no-underline"].sort());
    }
  });

  it("Given an aria-label, then the link is named by it", () => {
    const out = html(
      <ButtonLink href="tel:+15551112222" aria-label="Call Dani">
        Call
      </ButtonLink>,
    );

    expect(out).toContain('aria-label="Call Dani"');
  });

  it("Given `render` (a router link element), then the link renders through it with the same `href`, classes and words", () => {
    const plain = html(<ButtonLink href="/jobs">Review</ButtonLink>);

    const routed = html(
      <ButtonLink href="/jobs" render={<FakeRouterLink />}>
        Review
      </ButtonLink>,
    );

    expect(routed).toContain("data-router-link");
    expect(routed).toContain('href="/jobs"');
    expect(routed).toContain(">Review</a>");
    expect(classOf(routed)).toEqual(classOf(plain));
  });
});
