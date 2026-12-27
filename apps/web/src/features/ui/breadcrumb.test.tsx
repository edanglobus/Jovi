// Spec: agent-os/specs/2026-12-27-0140-web-getting-around (Breadcrumbs). The links stand on the color at
// the top of a page, where the link blue is too weak to read (B673).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Breadcrumb, JobBreadcrumb } from ".";

const JOB = { id: "0193b6a0-7c00-7000-8000-000000000001", number: 1005 };
const words = (html: string) => html.replace(/<[^>]+>/g, "");

describe("the breadcrumb over a page's title", () => {
  it("Given an inner page, then the page above it is a link and its own name is the current page", () => {
    const out = renderToStaticMarkup(
      <Breadcrumb above={[{ label: "Money", href: "/money" }]} here="History" />,
    );

    expect(words(out)).toBe("Money / History");
    expect(out).toMatch(/<nav aria-label="Breadcrumb">/);
    expect(out).toMatch(/<a [^>]*href="\/money"[^>]*>Money<\/a>/);
    expect(out).toContain('<span aria-current="page">History</span>');
    expect(out).toContain('<span aria-hidden="true"> / </span>');
  });

  it("Given any background, then its links are in the text color with a line under them, never the link blue", () => {
    const out = renderToStaticMarkup(
      <Breadcrumb above={[{ label: "Money", href: "/money" }]} here="History" />,
    );

    expect(out).toContain("var(--color-text-primary)");
    expect(out).toContain("text-decoration:underline");
    expect(out).not.toMatch(/text-link/);
  });

  it("Given a page of a job, then Jobs opens the list and the number opens the job", () => {
    const out = renderToStaticMarkup(<JobBreadcrumb job={JOB} here="Estimate" />);

    expect(words(out)).toBe(`Jobs / #${JOB.number} / Estimate`);
    expect(out).toMatch(/<a [^>]*href="\/jobs"/);
    expect(out).toContain(`href="/jobs?job=${JOB.id}"`);
  });
});
