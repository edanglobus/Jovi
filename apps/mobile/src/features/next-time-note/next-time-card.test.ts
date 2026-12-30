// Spec: agent-os/specs/2026-12-27-1425-note-for-next-time (B866), the card on both open job pages. Its place on
// them: tech-job/job-estimate.test.ts and owner-job/owner-job-page.test.ts.
import type { NextTimeNote } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import { NextTimeCard } from ".";
import { NextTimeCard as Card } from "./components/NextTimeCard";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const NOTE: NextTimeNote = {
  id: "0193b6a0-7c00-7000-8000-0000000000d1",
  text: "Side gate sticks, lift it.",
  at: "2026-12-14T03:00:00.000Z",
  byName: "Mike Davis",
  isMine: true,
};
const onRemoved = vi.fn();

async function openCard(parts: Partial<NextTimeNote> = {}, answer: unknown = good(undefined)) {
  const calls = fakeRoutes({ removeNextTimeNote: () => answer });
  const card = await open(() =>
    jsx(Card, {
      businessId: A,
      note: { ...NOTE, ...parts },
      timeZone: "America/New_York",
      onRemoved,
    }),
  );
  return { calls, card };
}
const asked = (card: Awaited<ReturnType<typeof open>>) => card.parts("Dialog")[0]?.visible;

beforeEach(async () => {
  await start("2026-12-27T15:00:00.000Z");
  onRemoved.mockClear();
  seen.businesses = { [A]: ["job.close"] };
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the note from the last visit", () => {
  it.each([
    ["the reader", {}, "You know this one", "You wrote this on December 13, 2026"],
    [
      "someone else",
      { isMine: false },
      "Good to know",
      "Mike Davis wrote this on December 13, 2026",
    ],
    [
      "an erased person",
      { isMine: false, byName: null },
      "Good to know",
      "Written on December 13, 2026",
    ],
  ])("Given a note by %s, then the title and the line say so", async (_, parts, title, line) => {
    const { card } = await openCard(parts);

    expect(card.parts("GroupCard")[0]?.title).toBe(title);
    expect(card.parts("InfoRow")).toEqual([
      expect.objectContaining({ label: line, value: "“Side gate sticks, lift it.”" }),
    ]);
  });

  it.each([null, undefined])("Given no note (%s), then there is no card", async (note) => {
    const card = await open(() =>
      jsx(NextTimeCard, { businessId: A, note, timeZone: "America/New_York", onRemoved }),
    );

    expect(card.parts("GroupCard")).toEqual([]);
  });

  it("Given another tech's note, then a tech can't remove it and an owner can", async () => {
    const tech = await openCard({ isMine: false });
    expect(tech.card.canPress("Remove")).toBe(false);
    await leave();

    seen.businesses = { [A]: ["job.close", "job.view_all", "customer.view"] };
    const owner = await openCard({ isMine: false });
    expect(owner.card.canPress("Remove")).toBe(true);
  });
});

describe("removing it", () => {
  const remove = async (card: Awaited<ReturnType<typeof open>>) => {
    await card.press("Remove");
    expect(asked(card)).toBe(true);
    expect(card.parts("Dialog")[0]?.main).toMatchObject({ danger: true });
    (card.parts("Dialog")[0]?.main as { onPress?: () => void } | undefined)?.onPress?.();
    await settle();
  };

  it.each([
    ["removed", good(undefined)],
    ["gone already", bad("not_found", 404)],
  ])(
    "Given Remove and yes, when it is %s, then the card goes and the job reads again",
    async (_, answer) => {
      const { card } = await openCard({}, answer);

      await remove(card);

      expect(card.parts("GroupCard")).toEqual([]);
      expect(onRemoved).toHaveBeenCalledTimes(1);
    },
  );

  it("Given it fails, then the note stays and the question says so", async () => {
    const { card } = await openCard({}, bad("service_unavailable"));

    await remove(card);

    expect(card.parts("GroupCard")).toHaveLength(1);
    expect(card.parts("Dialog")[0]?.failed).toBe(
      "The note is still there. Check your connection and try again.",
    );
    expect(onRemoved).not.toHaveBeenCalled();
  });
});
