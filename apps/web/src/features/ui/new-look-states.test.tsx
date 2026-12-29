// B931, spec 2026-12-28-1400-servlex-look: loading and a banner in the new look.
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { cssRules } from "../../../test/css-rules";
import { LoadingState } from ".";

const rules = cssRules(new URL("./ui.css", import.meta.url).pathname);
const NEW = '[data-new-look="on"]';
const bodyOf = (selector: string, at = "") => {
  const found = rules.filter((rule) => rule.selector === selector && rule.at.includes(at));
  if (found.length === 0) throw new Error(`No rule for ${selector}`);
  return new Map(found.flatMap(({ body }) => [...body]));
};

describe("loading in the new look", () => {
  it("Given a page that loads, then it shows a list's shape, and what loads is only heard", () => {
    expect(bodyOf(`${NEW} .loading-state p`).get("clip-path")).toBe("inset(50%)");
    expect(bodyOf(`${NEW} .loading-state span`).get("display")).toBe("flex");
    expect(renderToString(<LoadingState label="Loading jobs…" />)).toMatch(
      /role="status"[^>]*>Loading jobs…/,
    );
  });

  it("Given Today loads, then its blue card is there first; no other page has it", () => {
    expect(renderToString(<LoadingState hasDayCard />)).toContain("data-day-card");
    expect(renderToString(<LoadingState />)).not.toContain("data-day-card");
    expect(
      bodyOf(`${NEW} .loading-state[data-day-card] [data-skeleton]:first-of-type`).get(
        "background",
      ),
    ).toContain("--color-day-from");
  });

  it("Given a person who asked for less motion, then the shapes stand still", () => {
    const shape = `${NEW} .loading-state span::before`;
    const moving = rules.filter(
      ({ selector, body }) => selector.includes(shape) && body.has("animation"),
    );
    expect(moving.map(({ at }) => at)).toEqual([expect.stringContaining("no-preference")]);
    expect(bodyOf(`${NEW} .loading-state [data-skeleton]`).get("animation")).toBe("none");
  });
});

it("Given no connection in the new look, then the banner's button is white on its gray", () => {
  expect(bodyOf(`${NEW} .banner button`).get("background")).toBe("var(--color-bg-surface)");
});
