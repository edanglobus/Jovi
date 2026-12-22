// Spec: agent-os/specs/2026-12-22-0800-web-shell-v4 (SidebarCard). Avatar sm, name 13/600,
// detail 12 text/secondary; bordered card radius 12 for the business.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SidebarCard } from "./index";

const rootTag = (out: string) => out.match(/^<[a-z]+\b[^>]*>/)?.[0] ?? "";

describe("@jovi/ui/web SidebarCard", () => {
  it("Given `SidebarCard` with `name` and `detail`, then an avatar with the name's initials, the name and the detail show; `bordered` draws the 1 px card, radius 12", () => {
    const plain = renderToStaticMarkup(<SidebarCard name="Rossi Locksmith" detail="Owner" />);

    const bordered = renderToStaticMarkup(
      <SidebarCard name="Rossi Locksmith" detail="Owner" bordered />,
    );

    expect(plain).toMatch(/role="img"[^>]*aria-label="Rossi Locksmith"/);
    expect(plain).toMatch(/>RL</);
    expect(plain).toMatch(/>Rossi Locksmith</);
    expect(plain).toMatch(/<[a-z]+\b[^>]*text-text-secondary[^>]*>Owner</);
    expect(rootTag(plain)).not.toContain("rounded-card");
    expect(rootTag(bordered)).toMatch(/\bborder\b/);
    expect(rootTag(bordered)).toContain("border-border-default");
    expect(rootTag(bordered)).toContain("rounded-card");
  });
});
