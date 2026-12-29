// Spec: agent-os/specs/2026-12-27-1520-nice-work (B867): the owner's card on a done job and the tech's on
// Today. Their place on the pages: past-job/past-job-screen.test.ts and today/today.test.ts.
import type { JobDetail, JobThanks, MyThanks as MyThanksItem } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import { ThanksCard as Door, MyThanks } from ".";
import { ThanksCard } from "./components/ThanksCard";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const ZONE = "America/New_York";
const NONE: JobThanks = { jobsDone: null, sent: null };
const SENT: NonNullable<JobThanks["sent"]> = {
  text: "Nice work on that door.",
  at: "2026-12-27T16:52:00.000Z",
  seenAt: null,
  byName: "Sam Carter",
  isMine: true,
};

beforeEach(() => start("2026-12-27T17:00:00.000Z"));
afterEach(async () => {
  look.isNew = false;
  await leave();
  vi.useRealTimers();
});

async function openCard(thanks: JobThanks, answer: unknown = good(undefined)) {
  const calls = fakeRoutes({ giveThanks: () => answer });
  const card = await open(() =>
    jsx(ThanksCard, { businessId: A, jobId: JOB, techName: "Mike Reyes", thanks, timeZone: ZONE }),
  );
  return { calls, card };
}
const title = (card: Awaited<ReturnType<typeof open>>) => card.parts("GroupCard")[0]?.title;
const bodies = (calls: ReturnType<typeof fakeRoutes>) =>
  calls.asked("giveThanks").map(({ body }) => body);

describe("the owner's card", () => {
  it("Given a done job of Mike, then one press sends Nice work and the card says what was said", async () => {
    const { calls, card } = await openCard(NONE);
    expect(title(card)).toBe("Say something to Mike");

    await card.press("Nice work");
    await settle();

    expect(bodies(calls)).toEqual([{ businessId: A }]);
    expect(title(card)).toBe("You told Mike");
    expect(card.parts("InfoRow")[0]?.value).toBe("“Nice work”");
    expect(card.parts("GroupCard")[0]?.note).toBe("Mike hasn't read it yet");
  });

  it("Given his 100th job, then the card says so", async () => {
    const { card } = await openCard({ jobsDone: 100, sent: null });

    expect(title(card)).toBe("That was Mike's 100th job on Servlex");
  });

  it("Given own words, then blank can't be sent and the words go trimmed", async () => {
    const { calls, card } = await openCard(NONE);
    await card.press("Write to Mike");
    const input = () => card.parts("Input")[0] as { onChangeText: (text: string) => void };
    expect(card.parts("Input")[0]?.maxLength).toBe(300);
    input().onChangeText("   ");
    await settle();
    expect(card.parts("Button")[0]?.disabled).toBe(true);

    input().onChangeText(" Thank you, Mike. ");
    await settle();
    await card.press("Send");
    await settle();

    expect(bodies(calls)).toEqual([{ businessId: A, text: "Thank you, Mike." }]);
    expect(card.parts("InfoRow")[0]?.value).toBe("“Thank you, Mike.”");
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939)
  it("Given the new look, then writing opens a sheet whose quick words fill the field, and it sends the field", async () => {
    look.isNew = true;
    const { calls, card } = await openCard(NONE);
    expect(card.has("BottomSheet")).toBe(false);
    await card.press("Write to Mike");
    expect(card.parts("BottomSheet")[0]?.title).toBe("Say something to Mike");
    expect(card.button("Send")?.disabled).toBe(true);

    await card.pick("The customer was happy");
    expect(card.parts("InputRow")[0]?.value).toBe("The customer was happy");
    await card.press("Send");
    await settle();

    expect(bodies(calls)).toEqual([{ businessId: A, text: "The customer was happy" }]);
    expect(card.has("BottomSheet")).toBe(false);
  });

  it("Given it fails, then the buttons stay and it says so; when another was sent first, it doesn't", async () => {
    const failed = await openCard(NONE, bad("service_unavailable"));
    await failed.card.press("Nice work");
    await settle();
    expect(failed.card.text()).toContain("It didn't go out.");
    expect(failed.card.canPress("Nice work")).toBe(true);
    await leave();

    const late = await openCard(NONE, bad("already_thanked", 409));
    await late.card.press("Nice work");
    await settle();
    expect(late.card.text()).not.toContain("It didn't go out.");
  });

  it.each([
    ["the owner's, not read", {}, "You told Mike", "Mike hasn't read it yet"],
    [
      "a partner's, read",
      { isMine: false, seenAt: "2026-12-27T17:00:00.000Z" },
      "Sam told Mike",
      "Mike read it",
    ],
    ["somebody erased", { isMine: false, byName: null }, "Said to Mike", "Mike hasn't read it yet"],
  ])("Given one already sent, %s, then it says so", async (_, parts, heading, note) => {
    const { card } = await openCard({ jobsDone: null, sent: { ...SENT, ...parts } });

    expect(card.parts("GroupCard")[0]).toMatchObject({ title: heading, note });
    expect(card.canPress("Nice work")).toBe(false);
  });

  it.each([null, undefined])("Given nothing to say (%s), then there is no card", async (thanks) => {
    const card = await open(() =>
      jsx(Door, { businessId: A, job: { id: JOB, thanks } as JobDetail, timeZone: ZONE }),
    );

    expect(card.parts("GroupCard")).toEqual([]);
  });
});

describe("the tech's card on Today", () => {
  const first: MyThanksItem = {
    id: "0193b6a0-7c00-7000-8000-0000000000e1",
    text: "Nice work on that door.",
    at: "2026-12-27T16:52:00.000Z",
    jobsDone: 100,
    byName: "Sam Carter",
    jobNumber: 1007,
    jobTypeName: "House lockout",
  };
  const second = {
    ...first,
    id: "0193b6a0-7c00-7000-8000-0000000000e2",
    text: null,
    jobsDone: null,
  };

  async function openToday(thanks: MyThanksItem[], answer: unknown = good(undefined)) {
    const calls = fakeRoutes({
      listMyThanks: () => good({ thanks }),
      markThanksSeen: () => answer,
    });
    const card = await open(() => jsx(MyThanks, { timeZone: ZONE }));
    await settle();
    return { calls, card };
  }

  it("Given two, then the newest shows with who, the job, the words and the count, and Got it brings the next", async () => {
    const { calls, card } = await openToday([first, second]);
    expect(card.text()).toContain("Sam Carter, about House lockout #1007");
    expect(card.text()).toContain("Nice work on that door.");
    expect(card.text()).toContain("That was your 100th job on Servlex.");
    expect(card.text()).toContain("1 more after this");

    await card.press("Got it");
    await settle();

    expect(calls.asked("markThanksSeen")).toEqual([{ params: { thanksId: first.id } }]);
    expect(card.text()).toContain("Nice work");
    expect(card.text()).not.toContain("100th");
  });

  it("Given Got it fails, then it stays and says so; given it is gone already, then it goes", async () => {
    const { card } = await openToday([first], bad("service_unavailable"));
    await card.press("Got it");
    await settle();
    expect(card.text()).toContain("That didn't go through.");
    expect(card.canPress("Got it")).toBe(true);
    await leave();

    const gone = await openToday([first], bad("not_found", 404));
    await gone.card.press("Got it");
    await settle();
    expect(gone.card.canPress("Got it")).toBe(false);
  });

  it("Given none, or the page is not in front, then nothing shows", async () => {
    const none = await openToday([]);
    expect(none.card.text()).toBe("");
    await leave();

    seen.focused = false;
    const behind = await openToday([first]);
    seen.focused = true;
    expect(behind.calls.asked("listMyThanks")).toEqual([]);
  });
});
