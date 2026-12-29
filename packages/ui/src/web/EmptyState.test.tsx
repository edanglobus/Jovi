// B343: the web EmptyState (design web-jobs-empty): server markup.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, EmptyState } from "./index";

describe("@jovi/ui/web EmptyState", () => {
  it("Given title, body, icon and an action, then a heading with the title, the body text, the icon in a round 56 px tile (hidden from screen readers) and the action show, centered", () => {
    const out = renderToStaticMarkup(
      <EmptyState
        icon="briefcase"
        title="No jobs yet"
        body="When a customer calls, add the job and send it to a tech."
      >
        <Button variant="secondary" icon="plus">
          New job
        </Button>
      </EmptyState>,
    );
    expect(out).toMatch(/<h2[^>]*>No jobs yet<\/h2>/);
    expect(out).toContain("When a customer calls, add the job and send it to a tech.");
    expect(out).toMatch(/aria-hidden="true"[^>]*class="[^"]*size-14[^"]*rounded-full/);
    expect(out).toContain("lucide-briefcase");
    expect(out).toContain("New job");
    expect(out).toContain("text-center");
    expect(out).toContain("items-center");
  });

  // B545
  it("Given a picture, then it takes the icon's place, over bigger words", () => {
    const out = renderToStaticMarkup(
      <EmptyState
        icon="briefcase"
        picture={<img src="/a.webp" alt="" />}
        title="Quiet."
        body="Hi"
      />,
    );
    expect(out).toContain('src="/a.webp"');
    expect(out).not.toContain("<svg");
    expect(out).toMatch(/<h2 class="[^"]*text-heading-1/);
  });

  it("Given no icon and no body, then only the title and the actions show", () => {
    const out = renderToStaticMarkup(
      <EmptyState title="No jobs match">
        <Button variant="tertiary">Clear filters</Button>
      </EmptyState>,
    );
    expect(out).toContain("No jobs match");
    expect(out).toContain("Clear filters");
    expect(out).not.toContain("<svg");
    expect(out).not.toContain("<p");
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B919).
  it("Given an object, then only the new look shows its picture, as a hidden background that is silent, and the icon goes", () => {
    const out = renderToStaticMarkup(
      <EmptyState icon="users" title="No customers" object="/door.webp" />,
    );
    expect(out).toMatch(/<span aria-hidden="true" class="hidden [^"]*look:flex/);
    expect(out).toContain("/door.webp");
    expect(out).not.toContain("<img");
    expect(out).toMatch(/class="[^"]*size-14[^"]*look:hidden/);
  });

  it("Given no object, then nothing of the new look's card is there", () => {
    expect(renderToStaticMarkup(<EmptyState title="No jobs" />)).not.toContain("look:");
  });
});
