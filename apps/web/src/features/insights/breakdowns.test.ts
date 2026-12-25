// Spec: agent-os/specs/2026-12-15-1125-month-breakdowns (Web states). The state of a part of This
// month that has its own ask: the payroll card (B235). Plain .ts, tested in node.
// Assumed shape: `breakdownsView(pageState, { isPending, hasData, errorCode })`:
// "none" | "loading" | "error" | "ready". The cards of B191 and B247 went with B460.
import { describe, expect, it } from "vitest";
import { breakdownsView } from "./breakdowns";
import { insightsQuery } from "./insights";

const ready = { isPending: false, hasData: true, errorCode: null };

describe("breakdowns state", () => {
  it("Given the breakdowns are loading, when This month shows its numbers, then the cards are loading", () => {
    const query = { isPending: true, hasData: false, errorCode: null };

    const view = breakdownsView("ready", query);

    expect(view).toBe("loading");
  });

  it("Given the breakdowns failed while the month loaded, when This month shows, then the cards show the error in their place", () => {
    const query = { isPending: false, hasData: false, errorCode: "internal" };

    const view = breakdownsView("ready", query);

    expect(view).toBe("error");
  });

  it("Given an empty month (B106 empty state), when This month shows, then no highlights or cards show", () => {
    const view = breakdownsView("empty", ready);

    expect(view).toBe("none");
  });

  it.each(["permission_denied", "not_found", "no_business"])(
    "Given the breakdowns answer %s with breakdowns held, when This month shows, then the held breakdowns no longer show",
    (code) => {
      const query = { isPending: false, hasData: true, errorCode: code };

      const view = breakdownsView("ready", query);

      expect(view).not.toBe("ready");
    },
  );

  it("Given the month or the business changes, when the page asks again, then the breakdowns are asked with the same business and month as the tiles", () => {
    const asks = [
      ["0193b6a0-7c00-7000-8000-00000000000a", null],
      ["0193b6a0-7c00-7000-8000-00000000000a", "2026-10"],
      ["0193b6a0-7c00-7000-8000-00000000000b", "2026-10"],
    ] as const;

    const queries = asks.map(([business, month]) => insightsQuery(business, month));

    expect(queries).toEqual([
      { businessId: "0193b6a0-7c00-7000-8000-00000000000a" },
      { businessId: "0193b6a0-7c00-7000-8000-00000000000a", month: "2026-10" },
      { businessId: "0193b6a0-7c00-7000-8000-00000000000b", month: "2026-10" },
    ]);
  });
});
