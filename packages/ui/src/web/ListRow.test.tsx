// Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (shape.md, Look): one row of a GroupCard.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ListRow } from "./index";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const shownText = (out: string) => out.split(/<[^>]+>/).filter((part) => part !== "");

describe("@jovi/ui/web ListRow", () => {
  it("Given a title, line and end, then a <li> shows them in that order", () => {
    const out = html(
      <ListRow title="Kevin Brooks" line="3:00 PM" end={<button type="button">Assign</button>} />,
    );

    expect(out).toMatch(/^<li\b/);
    expect(shownText(out)).toEqual(["Kevin Brooks", "3:00 PM", "Assign"]);
  });

  it('Given `tone="warning"`, then the line is in the warning color; none, then gray', () => {
    const warning = html(<ListRow title="Kevin" line="no tech yet" tone="warning" />);
    const plain = html(<ListRow title="Kevin" line="no tech yet" />);

    expect(warning).toContain("text-status-warning");
    expect(plain).not.toContain("text-status-warning");
    expect(plain).toContain("text-text-tertiary");
  });

  it("Given a time and a bar, then the time comes first and the bar has its status color, hidden from screen readers", () => {
    const out = html(<ListRow time="9:00 AM" bar="success" title="James Carter" />);

    expect(shownText(out)).toEqual(["9:00 AM", "James Carter"]);
    expect(out).toMatch(/<span aria-hidden="true" class="[^"]*bg-status-success/);
  });

  it("Given an avatar name, then the initials show and are hidden from screen readers (the title says the name)", () => {
    const out = html(<ListRow avatar="Dana Rosen" title="Dana Rosen" />);

    expect(out).toMatch(/<span aria-hidden="true"[^>]*><span role="img"/);
    expect(shownText(out)).toEqual(["DR", "Dana Rosen"]);
  });

  it("Given `onOpen`, then the title is the row's one button over the whole row, and a button at the end stays above it", () => {
    const end = <button type="button">Close job</button>;
    const out = html(<ListRow title="James" line="Rekey" end={end} onOpen={() => undefined} />);
    const still = html(<ListRow title="James" line="Rekey" />);

    expect(out).toMatch(/<button type="button" class="[^"]*after:inset-0[^"]*">James<\/button>/);
    expect(out).toMatch(/class="[^"]*z-10[^"]*"><button type="button">Close job/);
    expect(still).not.toContain("<button");
  });

  it("Given an amount, then it shows last with even digits; null keeps its place empty; left out, no place", () => {
    const priced = html(<ListRow title="James" end="Done" amount="$240.00" />);
    const none = html(<ListRow title="James" end="Done" amount={null} />);
    const without = html(<ListRow title="James" end="Done" />);

    expect(shownText(priced)).toEqual(["James", "Done", "$240.00"]);
    expect(priced).toContain("tabular-nums");
    expect(none).toContain("tabular-nums");
    expect(shownText(none)).toEqual(["James", "Done"]);
    expect(without).not.toContain("tabular-nums");
  });

  it("Given a narrow window, then the row wraps and long words break, so nothing is cut off", () => {
    const out = html(<ListRow title="James" />);

    expect(out).toContain("flex-wrap");
    expect(out).toContain("wrap-anywhere");
    expect(out).not.toContain("truncate");
  });

  // Spec: agent-os/specs/2026-12-22-2012-web-money-insights-v4 (Part 2, Shared parts).
  it("Given `ListRow` `amountTone`, then the amount is green for good and red for bad; left out, it looks as before", () => {
    const amountClass = (amountTone?: "good" | "bad") => {
      const tone = amountTone ? { amountTone } : {};
      const out = html(<ListRow title="Revenue" amount="+42%" {...tone} />);
      return /<span class="([^"]*)">\+42%</.exec(out)?.[1];
    };

    expect(amountClass("good")).toMatch(/text-(money-positive|status-success)/);
    expect(amountClass("good")).not.toContain("text-text-primary");
    expect(amountClass("bad")).toMatch(/text-(money-negative|status-danger)/);
    expect(amountClass()).toContain("text-text-primary");
    expect(amountClass()).not.toMatch(/text-(money|status)-/);
  });
});
