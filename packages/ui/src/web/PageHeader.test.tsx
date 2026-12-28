// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-0800-web-shell-v4 (PageHeader). <h1> 30/38 600, subtitle 14
// text/secondary, actions in a row at the end, top aligned.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PageHeader, pageHeading } from "./index";

function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(node);
  return host;
}

/** The nearest box that holds both elements. */
function rowOf(one: Element, other: Element): Element | null {
  let box: Element | null = one.parentElement;
  while (box && !box.contains(other)) box = box.parentElement;
  return box;
}

describe("@jovi/ui/web PageHeader", () => {
  it("Given `title`, `subtitle` and `actions`, then one `<h1>` with the title (30/38, 600), the subtitle under it in `text-text-secondary`, and the actions at the end of the same row", () => {
    const host = mount(
      <PageHeader
        title="Jobs"
        subtitle="All jobs this month"
        actions={<button type="button">Export</button>}
      />,
    );

    const headings = host.querySelectorAll("h1");
    const h1 = headings[0];
    const subtitle = [...host.querySelectorAll("p")].find(
      (one) => one.textContent === "All jobs this month",
    );
    const action = host.querySelector("button");
    expect(headings).toHaveLength(1);
    expect(h1?.textContent).toBe("Jobs");
    expect(h1?.className).toContain("text-heading-1");
    expect(subtitle?.className).toContain("text-text-secondary");
    expect(h1 && subtitle ? h1.compareDocumentPosition(subtitle) : 0).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    const row = h1 && action ? rowOf(h1, action) : null;
    expect(row?.className).toMatch(/\bflex\b/);
    expect(row?.className).not.toMatch(/\bflex-col\b/);
    expect(row?.className).toMatch(/\bjustify-between\b|\bitems-start\b/);
    expect(row?.lastElementChild?.contains(action)).toBe(true);
    expect(row?.lastElementChild?.contains(h1 ?? null)).toBe(false);
  });

  it("Given `isOneRow`, then a phone keeps the title and its button in one row", () => {
    const host = mount(<PageHeader title="Jobs" actions="Import" isOneRow />);

    expect(host.innerHTML).not.toContain("basis-full");
  });

  it("Given a page header with actions, then under 600 px they go below the title", () => {
    const host = mount(<PageHeader title="Team" actions={<button type="button">Invite</button>} />);

    // A full-width title in a row that wraps pushes the actions to the next line.
    expect(host.querySelector("header")?.className).toContain("flex-wrap");
    expect(host.querySelector("h1")?.parentElement?.className).toContain("max-[600px]:basis-full");
  });

  it("Given only `title`, then no subtitle and no actions box show", () => {
    const host = mount(<PageHeader title="Jobs" />);

    const h1 = host.querySelector("h1");
    expect(h1?.textContent).toBe("Jobs");
    expect(host.querySelector("p")).toBeNull();
    expect(host.textContent).toBe("Jobs");
    expect(host.querySelectorAll("*").length).toBeLessThanOrEqual(3);
  });

  it("Given `eyebrow` and `badge`, then the eyebrow is above the title and the badge beside it, outside the `<h1>`", () => {
    const host = mount(
      <PageHeader
        title="Estimate E-1007"
        eyebrow={<a href="/jobs">Jobs</a>}
        badge={<b>Draft</b>}
      />,
    );

    const h1 = host.querySelector("h1");
    const back = host.querySelector("a");
    const badge = host.querySelector("b");
    expect(h1?.textContent).toBe("Estimate E-1007");
    expect(h1?.nextElementSibling).toBe(badge);
    expect(back && h1 ? back.compareDocumentPosition(h1) : 0).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("Given a dialog gives the focus to `pageHeading`, then the `<h1>` takes it and is no tab stop", () => {
    const host = mount(<PageHeader title="Team" />);
    document.body.append(host);

    pageHeading()?.focus();
    const focused = document.activeElement;
    host.remove();

    expect(focused).toBe(host.querySelector("h1"));
    expect(host.querySelector("h1")?.tabIndex).toBe(-1);
  });
});
