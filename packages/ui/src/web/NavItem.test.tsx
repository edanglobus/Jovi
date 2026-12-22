// Spec: agent-os/specs/2026-12-22-0800-web-shell-v4 (NavItem). Design components.png 287:36:
// 36 high, icon 20 + label, selected on bg/selected.
import type { AnchorHTMLAttributes } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NavItem } from "./index";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
/** The opening tag of the first link. */
const linkTag = (out: string) => out.match(/<a\b[^>]*>/)?.[0] ?? "";
/** Text between tags (what shows on screen, not attributes). */
const shownText = (out: string) =>
  out
    .split(/<[^>]+>/)
    .map((part) => part.trim())
    .filter((part) => part !== "");

/** A stand-in for the app's router link: marks itself so the test can see it was used. */
function FakeRouterLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a data-router-link="" {...props} />;
}

describe("@jovi/ui/web NavItem", () => {
  it("Given `label`, `icon` and `href`, then a link to `href` shows the icon (hidden from screen readers) and the label, 36 px high", () => {
    const out = html(<NavItem label="Jobs" icon="list" href="/jobs" />);

    const tag = linkTag(out);
    expect(tag).toContain('href="/jobs"');
    expect(tag).toContain("h-9");
    expect(out).toMatch(/<svg\b[^>]*aria-hidden="true"/);
    expect(shownText(out)).toEqual(["Jobs"]);
  });

  it('Given `active`, then the link has `aria-current="page"` and `bg-bg-selected`; not active, then no `aria-current` and hover `bg-bg-hover`', () => {
    const active = linkTag(html(<NavItem label="Jobs" icon="list" href="/jobs" active />));

    const idle = linkTag(html(<NavItem label="Jobs" icon="list" href="/jobs" />));

    expect(active).toContain('aria-current="page"');
    expect(active).toMatch(/(?<![:\w-])bg-bg-selected\b/);
    expect(idle).not.toContain("aria-current");
    expect(idle).toContain("hover:bg-bg-hover");
    expect(idle).not.toMatch(/(?<![:\w-])bg-bg-selected\b/);
  });

  it("Given `collapsed`, then only the icon shows and the link is named by `label`", () => {
    const out = html(<NavItem label="Jobs" icon="list" href="/jobs" collapsed />);

    expect(shownText(out)).toEqual([]);
    expect(out).toContain("<svg");
    expect(linkTag(out)).toContain('aria-label="Jobs"');
  });

  it("Given `render` (a router link element), then the item renders through it with the same `href`, classes and `aria-current`", () => {
    const plain = linkTag(html(<NavItem label="Jobs" icon="list" href="/jobs" active />));

    const routed = linkTag(
      html(<NavItem label="Jobs" icon="list" href="/jobs" active render={<FakeRouterLink />} />),
    );

    const classOf = (tag: string) => tag.match(/class="([^"]*)"/)?.[1];
    expect(routed).toContain("data-router-link");
    expect(routed).toContain('href="/jobs"');
    expect(routed).toContain('aria-current="page"');
    expect(classOf(routed)).toBeTruthy();
    expect(classOf(routed)).toBe(classOf(plain));
  });
});
