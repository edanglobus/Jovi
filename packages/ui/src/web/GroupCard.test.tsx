// Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (shape.md, Look): a titled card of rows.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GroupCard, ListRow } from "./index";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("@jovi/ui/web GroupCard", () => {
  it("Given a title and rows, then a <section> named by its <h2> on a gray band holds one list with the rows", () => {
    const out = html(
      <GroupCard title="Needs you">
        <ListRow title="Kevin Brooks" />
        <ListRow title="Dani owes $310.00" />
      </GroupCard>,
    );

    const id = out.match(/<section\b[^>]*aria-labelledby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(out).toMatch(new RegExp(`<h2 id="${id}"[^>]*>Needs you</h2>`));
    expect(out).toContain("bg-bg-selected");
    expect(out.match(/<ul\b/g)).toHaveLength(1);
    expect(out.match(/<li\b/g)).toHaveLength(2);
  });

  it("Given an action, then it shows by the title", () => {
    const out = html(<GroupCard title="Schedule" action={<a href="/calendar">Open</a>} />);

    expect(out).toMatch(/Schedule<\/h2><div[^>]*><a href="\/calendar">Open<\/a><\/div>/);
  });

  it("Given a note, then it shows under the rows; with no rows there is no empty list", () => {
    const withRow = html(
      <GroupCard title="Needs you" note="5 more">
        <ListRow title="Kevin Brooks" />
      </GroupCard>,
    );
    const empty = html(
      <GroupCard title="Needs you" note="Nothing needs you right now">
        {[]}
      </GroupCard>,
    );

    expect(withRow).toMatch(/<\/ul><p[^>]*>5 more<\/p>/);
    expect(empty).toContain(">Nothing needs you right now</p>");
    expect(empty).not.toContain("<ul");
  });

  it("Given empty (B559), then it shows in place of the rows, and not once there is a row", () => {
    const none = html(<GroupCard title="Schedule" empty={<p>No jobs today</p>} />);
    const some = html(
      <GroupCard title="Schedule" empty={<p>No jobs today</p>}>
        <ListRow title="Kevin Brooks" />
      </GroupCard>,
    );

    expect(none).toContain("No jobs today");
    expect(none).not.toContain("<ul");
    expect(some).not.toContain("No jobs today");
  });
});
