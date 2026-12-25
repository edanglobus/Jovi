// Spec: agent-os/specs/2026-12-25-1832-web-notices-and-dates (B603): an invite's dates are the business's
// days. The whole Team page in the shell; the API is a fake (test/people-api.fake.ts). The business is in
// Chicago and the browser in Tokyo, where late in Chicago's evening is already the next day.
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  field,
  inPanel,
  inviteLuis,
  openWaiting,
  panel,
  panelTitle,
  panelWords,
  pressMain,
  setUp,
  tearDown,
  waitingRow,
} from "../../../test/invite-panel.fake";
import { tomsInvite, waitingInvite } from "../../../test/invites.fake";
import { A, api, B, host, named, ok, sentTo, wait, words } from "../../../test/jobs-page.fake";
import {
  calm,
  EVERY,
  hold,
  openPage,
  setBusinesses,
  without,
  world,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

/** 11 PM in Chicago on Dec 20; the link ends at 11 PM on Dec 27. */
const LATE_EVENING = "2026-12-21T05:00:00.000Z";
const LUIS_LINE = "Invited by WhatsApp on Dec 20. The link works until Dec 27.";
const DATE = /\b(Dec|Jan) \d/;

beforeEach(() => {
  setUp();
  // The panel's tearDown takes it back.
  vi.stubEnv("TZ", "Asia/Tokyo");
});
afterEach(tearDown);

async function openLuis() {
  waitingInvite({ sentAt: LATE_EVENING });
  await openPage("/team");
  await openWaiting("Luis Perez");
}

describe("an invite's dates", () => {
  it('Given a link that ends at 11 PM on December 29 in the business\'s zone, when the invite is ready, then it reads "Waiting to join · works until Dec 29"', async () => {
    vi.setSystemTime(new Date("2026-12-23T05:00:00.000Z"));

    await inviteLuis("Text");

    expect(panelTitle()).toBe("Invite ready");
    expect(panelWords()).toContain("Waiting to join · works until Dec 29");
  });

  it('Given a waiting invite sent and ending late in the evening of the business, when it opens on Team, then "Invited by" and "The link works until" both say the business\'s days', async () => {
    await openLuis();

    expect(panelWords()).toContain(LUIS_LINE);
  });

  it('Given an expired invite, when it opens, then "The link expired on" says the business\'s day', async () => {
    tomsInvite({ sentAt: "2026-12-15T05:00:00.000Z" });
    await openPage("/team");

    await openWaiting("Tom Nguyen");

    expect(panelWords()).toContain("Invited by email on Dec 14. The link expired on Dec 21.");
  });

  it("Given the zone is still being read, when a waiting invite opens, then no date shows and its form is there; when the zone comes, then the line shows", async () => {
    const release = hold("getCalendar");
    await openLuis();
    const waiting = { words: panelWords(), send: inPanel("Send a new link") };

    release();
    await calm();

    expect(waiting.words).not.toMatch(DATE);
    expect(waiting.send?.hasAttribute("disabled")).toBe(false);
    expect(panelWords()).toContain(LUIS_LINE);
  });

  it("Given the zone is still being read, when a waiting invite is sent again, then it goes out and is ready with no date until the zone comes", async () => {
    const release = hold("getCalendar");
    await openLuis();

    await pressMain("Send a new link");
    const ready = { title: panelTitle(), words: panelWords() };
    release();
    await calm();

    expect(sentTo("resendInvite")).toHaveLength(1);
    expect(ready.title).toBe("Invite ready");
    expect(ready.words).not.toMatch(DATE);
    expect(panelWords()).toContain("Waiting to join · works until Dec 29");
  });

  it.each(["internal", "permission_denied", "not_found"])(
    "Given the zone's read fails or is refused (%s), then the dates show in the browser's zone and the panel stays open",
    async (code) => {
      world.fails.getCalendar = code;

      await openLuis();

      // Asked and failed: else the browser's zone was never the fallback.
      expect(sentTo("getCalendar").length).toBeGreaterThan(0);
      expect(panelTitle()).toBe("Luis Perez");
      expect(panelWords()).toContain("Invited by WhatsApp on Dec 21. The link works until Dec 28.");
      expect(field("Mobile phone").value).not.toBe("");
    },
  );

  it("Given business A in Chicago and B in New York, when B is picked, then B's invite has B's day, never A's", async () => {
    const inChicago = api.answers.getCalendar;
    api.answers.getCalendar = (input) => {
      const answer = inChicago?.(input) as { value: object };
      const isB = input.query?.businessId === B;
      return isB ? ok({ ...answer.value, timeZone: "America/New_York" }) : answer;
    };
    // 11:30 PM in Chicago is 12:30 AM of the next day in New York.
    const sentAt = "2026-12-21T05:30:00.000Z";
    waitingInvite({ sentAt });
    waitingInvite({ sentAt, businessId: B, name: "Tom Nguyen" });
    vi.stubEnv("TZ", "America/Los_Angeles");
    await openPage("/team");
    await openWaiting("Luis Perez");
    const ofA = panelWords();
    const release = hold("getCalendar");

    await setBusinesses({ [B]: EVERY });
    await openWaiting("Tom Nguyen");
    const early = panelWords();
    release();
    await calm();

    expect(ofA).toContain(LUIS_LINE);
    expect(early).toContain("Tom Nguyen");
    expect(early).not.toMatch(DATE);
    expect(panelWords()).toContain("Invited by WhatsApp on Dec 21. The link works until Dec 28.");
  });

  it.each(["Asia/Tokyo", "America/Los_Angeles"])(
    'Pin: given any zone (%s), then "7 days left", "1 day left" and "Email, expired" stay as they are',
    async (zone) => {
      vi.stubEnv("TZ", zone);
      waitingInvite({ sentAt: "2026-12-22T18:00:00.000Z" });
      waitingInvite({ name: "Ben Ortiz", expiresAt: "2026-12-23T05:00:00.000Z" });
      tomsInvite();

      await openPage("/team");

      expect(words(waitingRow("Luis Perez"))).toContain("7 days left");
      expect(words(waitingRow("Ben Ortiz"))).toContain("1 day left");
      expect(words(waitingRow("Tom Nguyen"))).toContain("Email, expired");
    },
  );

  it("Pin: given no `team.manage`, then no invite and no zone is asked for one", async () => {
    waitingInvite({ sentAt: LATE_EVENING });
    await setBusinesses({ [A]: without("team.manage") });

    await openPage("/team");
    await wait(100);

    expect(sentTo("listInvites")).toEqual([]);
    expect(sentTo("getCalendar")).toEqual([]);
    expect(named(host, "Invite a tech")).toBeUndefined();
    expect(panel()).toBeNull();
  });
});
