// Spec: agent-os/specs/2026-12-27-2350-dashboard-and-insights (Today on the web).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ListRow, StepSection } from "./index";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const shownText = (out: string) => out.split(/<[^>]+>/).filter((part) => part !== "");
const row = <ListRow title="James Carter" />;

describe("@jovi/ui/web StepSection", () => {
  it("Given a step, then a heading says its name, how many and what it means, over its own list of rows", () => {
    const out = html(
      <StepSection title="On the way" line="Driving to the customer" count={1} tone="info">
        {row}
      </StepSection>,
    );

    expect(shownText(out)).toEqual(["On the way", "1", "Driving to the customer", "James Carter"]);
    expect(out).toMatch(/<h3[\s\S]*<\/h3><ul/);
    expect(out).not.toContain("<button");
  });

  it("Given `folds`, then the heading is a closed button and the rows don't show", () => {
    const out = html(
      <StepSection title="Done" line="Closed today" count={5} tone="success" folds>
        {row}
      </StepSection>,
    );

    expect(out).toMatch(/<button[^>]*aria-expanded="false"/);
    expect(out).not.toContain("James Carter");
  });
});
