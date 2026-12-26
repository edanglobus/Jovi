// Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses (B626)
import { describe, expect, it, vi } from "vitest";
import { createNearPoint } from "./near-point";
import type { AddressFinder, Point, UsualAreas } from "./ports";

const OWNER = "0193b6a0-7c00-7000-8000-0000000000a0";
const SHOP = "0193b6a0-7c00-7000-8000-00000000000a";
/** Who asks, and for which business: the first argument of every counted call (B678). */
const BY = { userId: OWNER, businessId: SHOP };
const AUSTIN: Point = { lat: 30.26, lng: -97.74 };

function setup(area: Awaited<ReturnType<UsualAreas["of"]>>, isMapsDown = false) {
  const time = { now: 0 };
  const of = vi.fn<UsualAreas["of"]>(async () => area);
  const suggest = vi.fn<AddressFinder["suggest"]>(async () =>
    isMapsDown
      ? { ok: false, error: "unavailable" }
      : { ok: true, value: [{ placeId: "p1", mainText: "9 Oak Ave", secondaryText: null }] },
  );
  const resolve = vi.fn<AddressFinder["resolve"]>(async () => ({
    ok: true,
    value: { text: "9 Oak Ave, Austin", ...AUSTIN, city: "Austin", postalCode: "78701" },
  }));
  const near = createNearPoint({
    addresses: { suggest, resolve },
    areas: { of },
    now: () => time.now,
    maxWaitMs: 20,
  });
  return { time, of, suggest, resolve, near: () => near(OWNER, SHOP) };
}

describe("the point suggestions are near", () => {
  it("Given picked addresses, then it is their middle, read once in ten minutes and with no paid call", async () => {
    const { time, of, suggest, near } = setup({ point: AUSTIN, text: null });

    const first = await near();
    await near();
    const readsInside = of.mock.calls.length;
    time.now = 11 * 60_000;
    await near();

    expect(first).toEqual(AUSTIN);
    expect([readsInside, of.mock.calls.length]).toEqual([1, 2]);
    expect(suggest).not.toHaveBeenCalled();
  });

  it("Given only a text, then it is looked up once, also for two asks at the same time", async () => {
    const { suggest, resolve, near } = setup({ point: null, text: "Austin, TX" });

    const both = await Promise.all([near(), near()]);

    expect(both).toEqual([AUSTIN, AUSTIN]);
    expect(suggest).toHaveBeenCalledOnce();
    expect(resolve).toHaveBeenCalledOnce();
  });

  it("Given nothing is known, or the address service is down, then there is no point", async () => {
    const unknown = await setup({ point: null, text: null }).near();
    const down = await setup({ point: null, text: "Austin, TX" }, true).near();

    expect([unknown, down]).toEqual([null, null]);
  });

  it("Given the read fails, then there is no point, and the next ask reads again", async () => {
    const { of, near } = setup({ point: AUSTIN, text: null });
    of.mockRejectedValueOnce(new Error("connection lost"));

    const answers = [await near(), await near()];

    expect(answers).toEqual([null, AUSTIN]);
  });

  // Each lookup has its own token, so each one may count a search (B678).
  it.each([
    ["suggest", "unavailable"],
    ["suggest", "search_off"],
    ["resolve", "unavailable"],
  ] as const)(
    "Given the usual area's %s failed with %s, when an address is asked again, then it is not looked up again for ten minutes",
    async (call, error) => {
      const { time, near, ...calls } = setup({ point: null, text: "Austin, TX" });
      calls[call].mockResolvedValueOnce({ ok: false, error });

      const inside = [await near(), await near()];
      const looksInside = calls.suggest.mock.calls.length;
      time.now = 11 * 60_000;

      expect([inside, looksInside]).toEqual([[null, null], 1]);
      expect(await near()).toEqual(AUSTIN);
    },
  );

  it("Given the lookup of the usual area throws, when an address is asked again, then it is not looked up again", async () => {
    const { suggest, near } = setup({ point: null, text: "Austin, TX" });
    suggest.mockRejectedValueOnce(new Error("no idea"));

    const answers = [await near(), await near()];

    expect(answers).toEqual([null, null]);
    expect(suggest).toHaveBeenCalledOnce();
  });

  it("Given a slow lookup, then the suggestions don't wait for it, and a later ask has its point", async () => {
    const { resolve, near } = setup({ point: null, text: "Austin, TX" });
    const answer = await resolve(BY, { placeId: "p1", sessionToken: "s" });
    resolve.mockImplementationOnce(() => new Promise((done) => setTimeout(() => done(answer), 60)));

    const first = await near();
    await new Promise((done) => setTimeout(done, 80));

    expect([first, await near()]).toEqual([null, AUSTIN]);
  });

  // Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md
  it("Given a business with no point yet, when its usual area is looked up, then that search asks the check too, once for both calls", async () => {
    const { suggest, resolve, near } = setup({ point: null, text: "Austin, TX" });

    await near();

    // One token for both calls: the check counts them as one search.
    const sessionToken = expect.stringMatching(/^[0-9a-f-]{36}$/);
    expect(suggest.mock.calls).toEqual([[BY, { text: "Austin, TX", sessionToken }]]);
    const asked = suggest.mock.calls[0]?.[1] as unknown as { sessionToken: string };
    expect(resolve.mock.calls).toEqual([[BY, { placeId: "p1", sessionToken: asked.sessionToken }]]);
  });
});
