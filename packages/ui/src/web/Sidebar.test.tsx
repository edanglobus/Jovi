// Spec: agent-os/specs/2026-12-22-0800-web-shell-v4 (Sidebar). Ledger v4.4: full height, sticky,
// white, 1 px end line; top, items, bottom pinned.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Sidebar } from "./index";

describe("@jovi/ui/web Sidebar", () => {
  it("Given `label`, `top`, items and `bottom`, then a `<nav>` named by `label` shows `top`, the items, and `bottom` pinned to the bottom, full height, white with a 1 px end line", () => {
    const out = renderToStaticMarkup(
      <Sidebar label="Main" top={<span>TOP-PART</span>} bottom={<span>BOTTOM-PART</span>}>
        <a href="/jobs">ITEM-PART</a>
      </Sidebar>,
    );

    const nav = out.match(/<nav\b[^>]*>/)?.[0] ?? "";
    const order = ["TOP-PART", "ITEM-PART", "BOTTOM-PART"].map((part) => out.indexOf(part));
    expect(nav).toContain('aria-label="Main"');
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(nav).toMatch(/\bh-(screen|dvh|svh)\b/);
    expect(nav).toContain("bg-bg-surface");
    expect(nav).toMatch(/\bborder-e\b/);
    expect(nav).toContain("border-border-default");
    expect(nav).toMatch(/\bflex-col\b/);
    // Pinned: the bottom part's box is pushed down with an auto block-start margin.
    const beforeBottom = out.slice(0, out.indexOf("BOTTOM-PART"));
    const bottomBox = [...beforeBottom.matchAll(/<div\b[^>]*>/g)].at(-1)?.[0] ?? "";
    expect(bottomBox).toMatch(/\bmt-auto\b/);
  });
});
