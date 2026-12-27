// Spec: agent-os/specs/2026-12-14-2230-web-layout (Components).
// Design: design/components/15-web.png, 14-messages-and-overlays.png,
// design/web/01-dashboard-owner-and-dispatcher/ (loading, error, offline frames).
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { buttonNamed, expand, fire, html } from "../../../test/react-tree";
import { buttonStyle, EmptyState, ErrorState, LoadingState, OfflineBanner, PageHeader } from ".";

describe("PageHeader", () => {
  it("Given a PageHeader with title, subtitle and an action, when it renders, then the title is the page's heading and the action sits at the inline end", () => {
    const page = renderToString(
      <PageHeader
        title="Jobs"
        subtitle="All jobs this week"
        actions={<button type="button">Export</button>}
      />,
    );

    expect(page).toMatch(/<h1\b[^>]*>Jobs<\/h1>/);
    expect(page).toContain("All jobs this week");
    expect(page.indexOf("Export")).toBeGreaterThan(page.indexOf("Jobs"));
    // B344: the door's PageHeader puts the actions at the end with a class, not an inline style.
    expect(page).toMatch(/\bjustify-between\b|\bms-auto\b/);
    expect(page).not.toMatch(/\b(left|right)\b/);
  });
});

describe("Button", () => {
  it("Given the web's old accent Button, when it renders, then it uses the blue fill and white text of the main button", () => {
    expect(buttonStyle("accent")).toMatchObject({
      background: "var(--color-action-primary)",
      color: "var(--color-text-on-action)",
    });
  });
});

describe("EmptyState", () => {
  it("Given EmptyState with an action, when it renders, then it shows icon, title, body and the action button", () => {
    const onPress = vi.fn();
    const element = (
      <EmptyState
        icon="list"
        title="No jobs yet today"
        body="New jobs you create or accept show up here."
        action={{ label: "Create a job", onPress }}
      />
    );

    const page = renderToString(element);
    fire(buttonNamed(expand(element), "Create a job"), "onClick");

    expect(page).toContain("<svg");
    expect(page).toContain("No jobs yet today");
    expect(page).toContain("New jobs you create or accept show up here.");
    expect(page).toMatch(/<button\b[^>]*>(?:(?!<\/button>).)*Create a job/s);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe("LoadingState", () => {
  it('Given LoadingState, when it renders, then a status region says "Loading…" and skeleton blocks show', () => {
    const page = renderToString(<LoadingState />);

    expect(page).toMatch(/role="status"[^>]*>(?:(?!<\/).)*Loading…/s);
    expect((page.match(/data-skeleton/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});

describe("ErrorState", () => {
  it('Given ErrorState, when "Try again" is pressed, then onRetry runs', () => {
    const onRetry = vi.fn();
    const element = <ErrorState onRetry={onRetry} />;

    fire(buttonNamed(expand(element), "Try again"), "onClick");

    expect(renderToString(element)).toContain("Try again");
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("Given ErrorState with a title, when it renders, then that title shows in place of the default one", () => {
    const page = renderToString(
      <ErrorState onRetry={() => undefined} title="Jobs couldn't load" />,
    );

    expect(page).toContain(html("Jobs couldn't load"));
    expect(page).not.toContain("Something went wrong");
  });

  it("Given ErrorState with a body, when it renders, then that body shows", () => {
    const page = renderToString(
      <ErrorState onRetry={() => undefined} body="Your jobs are safe." />,
    );

    expect(page).toContain("Your jobs are safe.");
  });
});

describe("OfflineBanner", () => {
  it('Given OfflineBanner, when "Retry connection" is pressed, then onRetry runs', () => {
    const onRetry = vi.fn();
    const element = <OfflineBanner onRetry={onRetry} />;

    const page = renderToString(element);
    fire(buttonNamed(expand(element), "Retry connection"), "onClick");

    expect(page).toContain("<svg");
    expect(page).toContain(html("Retry connection"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
