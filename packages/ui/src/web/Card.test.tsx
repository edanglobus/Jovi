// B342: the web Card (Ledger: white, 1 px line, radius 12).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Card } from "./index";

describe("@jovi/ui/web Card", () => {
  it("Given <Card>, then it is white, 1 px border-border-default, rounded-card, padding 16, and a className is merged (a later padding wins)", () => {
    const out = renderToStaticMarkup(<Card>Body</Card>);
    for (const name of [
      "bg-bg-surface",
      "border",
      "border-border-default",
      "rounded-card",
      "p-4",
    ]) {
      expect(out, name).toContain(name);
    }
    expect(out).toContain(">Body<");
    const merged = renderToStaticMarkup(<Card className="p-0">Body</Card>);
    expect(merged).toContain("p-0");
    expect(merged).not.toContain("p-4");
  });
});
