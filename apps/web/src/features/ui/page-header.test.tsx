// Spec: agent-os/specs/2026-12-22-0800-web-shell-v4 (PageHeader). Every page gets the v4 header
// now: features/ui keeps its props and renders the door's PageHeader.
import { PageHeader as DoorPageHeader } from "@jovi/ui/web";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PageHeader } from ".";

describe("features/ui PageHeader", () => {
  it("Given the web's `PageHeader` from `features/ui`, then it renders `@jovi/ui/web`'s `PageHeader` with the same props", () => {
    const actions = <button type="button">Export</button>;

    const full = renderToStaticMarkup(
      <PageHeader title="Jobs" subtitle="All jobs this month" actions={actions} />,
    );
    const titleOnly = renderToStaticMarkup(<PageHeader title="Jobs" />);

    expect(full).toBe(
      renderToStaticMarkup(
        <DoorPageHeader title="Jobs" subtitle="All jobs this month" actions={actions} />,
      ),
    );
    expect(titleOnly).toBe(renderToStaticMarkup(<DoorPageHeader title="Jobs" />));
  });
});
