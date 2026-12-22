// Spec: agent-os/specs/2026-12-22-2301-get-started-card (The card): one step of the web checklist.
// Design: design/v4/v0-release/web-today-get-started.png (308:3031).
import type { AnchorHTMLAttributes } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Button, StepTile } from "./index";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const shownText = (out: string) => out.split(/<[^>]+>/).filter((part) => part !== "");
const step = {
  icon: "plus",
  mark: "Step 3",
  title: "Create a job",
  line: "Add the next customer call",
} as const;

/** A stand-in for the app's router link: marks itself so the test can see it was used. */
function FakeRouterLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a data-router-link="" {...props} />;
}

describe("@jovi/ui/web StepTile", () => {
  it("Given the next step, then a <li> shows its mark, title, line and Start in that order, and the title is no link", () => {
    const out = html(<StepTile {...step} action={<Button size="sm">Start</Button>} />);

    expect(out).toMatch(/^<li\b/);
    expect(shownText(out)).toEqual([
      "Step 3",
      "Create a job",
      "Add the next customer call",
      "Start",
    ]);
    expect(out.match(/<(?:a|button)\b/g)).toHaveLength(1);
  });

  it("Given a later open step with `href`, then its title is a link there, through `render` when given", () => {
    const plain = html(<StepTile {...step} title="Close a job" href="/jobs" />);
    const routed = html(
      <StepTile {...step} title="Close a job" href="/jobs" render={<FakeRouterLink />} />,
    );

    expect(plain).toMatch(/<a\b[^>]*href="\/jobs"[^>]*>Close a job<\/a>/);
    expect(routed).toMatch(/<a\b[^>]*data-router-link[^>]*>Close a job<\/a>/);
    expect(routed).toContain('href="/jobs"');
  });

  it("Given a later open step with `onOpen` (a drawer), then its title is a button", () => {
    const out = html(<StepTile {...step} onOpen={vi.fn()} />);

    expect(out).toMatch(/<button\b[^>]*type="button"[^>]*>Create a job<\/button>/);
    expect(out).not.toMatch(/<a\b/);
  });

  it('Given a done step, then it is marked done (web: "Done") on a gray tile with a check, and opens nothing', () => {
    const open = html(<StepTile {...step} href="/jobs" />);
    const done = html(<StepTile {...step} mark="Done" done href="/jobs" />);
    const tile = (out: string) => out.match(/^<li\b[^>]*class="([^"]*)"/)?.[1]?.split(" ") ?? [];

    expect(shownText(done)).toEqual(["Done", "Create a job", "Add the next customer call"]);
    expect(done).toContain("lucide-check");
    expect(done).not.toContain("lucide-plus");
    expect(done).not.toMatch(/<(?:a|button)\b/);
    expect(tile(open)).toContain("bg-bg-surface");
    expect(tile(done)).not.toContain("bg-bg-surface");
  });

  it("Given a step the person can't open, then it shows without a button or link", () => {
    const out = html(<StepTile {...step} />);

    expect(shownText(out)).toEqual(["Step 3", "Create a job", "Add the next customer call"]);
    expect(out).not.toMatch(/<(?:a|button)\b/);
  });

  it("Given a narrow tile, then long words break and nothing is cut off; the icon is hidden from screen readers", () => {
    const out = html(<StepTile {...step} />);

    expect(out).toContain("wrap-anywhere");
    expect(out).not.toMatch(/truncate|whitespace-nowrap/);
    expect(out).toMatch(/<svg\b[^>]*aria-hidden="true"|aria-hidden="true"[^>]*><svg/);
  });
});
