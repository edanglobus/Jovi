// B295. Spec: agent-os/specs/2026-12-20-2025-google-review-link (Search)
import type { GooglePlace } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { suggestBusinessPlaces } from "./business-places";
import type { BusinessManageCheck, BusinessPlaceSearch } from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const TOKEN = "0193b6a0-7c00-7000-8000-0000000000aa";

const place = (n: number): GooglePlace => ({
  placeId: `ChIJbright-${n}`,
  name: `Bright Home Services ${n}`,
  address: `${n} Greenville Ave, Dallas, TX`,
});

const liveAllows: BusinessManageCheck = { check: async () => undefined };

function search(answer: Awaited<ReturnType<BusinessPlaceSearch["suggest"]>>) {
  const calls: unknown[] = [];
  const places: BusinessPlaceSearch = {
    suggest: async (...asked) => {
      calls.push(asked);
      return answer;
    },
  };
  return { places, calls };
}

describe("suggest business places use case", () => {
  it('Given an owner, when they search "Bright Home" for their business, then they get at most 5 suggestions, each with placeId, name and address', async () => {
    const { places, calls } = search({ ok: true, value: [1, 2, 3, 4, 5, 6, 7].map(place) });

    const result = await suggestBusinessPlaces({ places, rights: liveAllows })(OLIVE, BUSINESS, {
      text: "Bright Home",
      sessionToken: TOKEN,
    });

    expect(result).toEqual({ ok: true, value: [1, 2, 3, 4, 5].map(place) });
    // B678: who asks and for which business come first, for the check that counts it.
    expect(calls).toEqual([
      [
        { userId: OLIVE, businessId: BUSINESS },
        { text: "Bright Home", sessionToken: TOKEN },
      ],
    ]);
  });

  it.each(["not_allowed", "unavailable", "not_in_plan", "search_off"] as const)(
    "Given Places fails with %s, when the owner searches, then the use case answers that reason",
    async (reason) => {
      const { places } = search({ ok: false, error: reason });

      const result = await suggestBusinessPlaces({ places, rights: liveAllows })(OLIVE, BUSINESS, {
        text: "Bright Home",
        sessionToken: TOKEN,
      });

      expect(result).toEqual({ ok: false, error: reason });
    },
  );

  it("Given token claims that still allow business.manage but the live check says no, when the caller searches, then it refuses and Places is never called", async () => {
    const { places, calls } = search({ ok: true, value: [place(1)] });
    const checked: unknown[] = [];
    const liveDenies: BusinessManageCheck = {
      check: async (userId, businessId) => {
        checked.push([userId, businessId]);
        throw new Error("permission denied");
      },
    };

    await expect(
      suggestBusinessPlaces({ places, rights: liveDenies })(OLIVE, BUSINESS, {
        text: "Bright Home",
        sessionToken: TOKEN,
      }),
    ).rejects.toThrow("permission denied");

    expect(checked).toEqual([[OLIVE, BUSINESS]]);
    expect(calls).toEqual([]);
  });
});
