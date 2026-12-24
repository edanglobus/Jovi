// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566): Team after a refusal. The whole page in the
// shell on the app's query client, every draw looked at (test/after-refusal.fake.tsx); the API is a
// fake (test/people-api.fake.ts). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askAgain,
  askInto500,
  OnAppClient,
  REFUSALS,
  refusal,
  refuse,
  seenSince,
  startAppClient,
} from "../../../test/after-refusal.fake";
import { waitingInvite } from "../../../test/invites.fake";
import { A, api, auth, button, inDialog, ok, shown, words } from "../../../test/jobs-page.fake";
import { setOnline } from "../../../test/mark-paid.fake";
import {
  EVERY,
  openPage,
  panels,
  press,
  pressRow,
  setUp,
  share,
  tearDown,
  title,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

const ERROR = "Your team couldn't load";
/** Try again, as the page words it with no connection. */
const TRY_OFFLINE = "Retry connection";
const READS = ["listMembers", "listInvites", "listPastMembers"];
/** A member, a waiting invite and a past member, with their phones. */
const PEOPLE = ["Dani Reyes", "(512) 555-0142", "Luis Perez", "(512) 555-0163", "Jordan Hayes"];
const setReads = (answer: () => unknown) => {
  for (const route of READS) api.answers[route] = answer;
};
const heldPeople = () => PEOPLE.filter((text) => shown().includes(text));
const openTeam = () => openPage("/team", (page) => <OnAppClient>{page}</OnAppClient>);

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: [...EVERY, "team.erase"] };
  waitingInvite();
  api.answers.listPastMembers = () =>
    ok({
      pastMembers: [
        {
          userId: "0193b6a0-7c00-7000-8000-0000000000a8",
          name: "Jordan Hayes",
          phone: "+13475550188",
          jobs: 38,
          leftAt: "2026-12-03T18:00:00.000Z",
          erasedAt: null,
          balanceCents: 0,
        },
      ],
    });
  startAppClient();
});
afterEach(() => {
  setOnline(true);
  tearDown();
});

describe("Team: a refusal, then a 500", () => {
  it.each(REFUSALS)(
    "Given Team is refused (%s), when the next read gets a 500 or the browser is offline, then no member, invite or past member shows",
    async (code) => {
      await openTeam();
      const held = heldPeople();

      const refused = await refuse(setReads, code);
      await askInto500(setReads);
      const after500 = seenSince(PEOPLE);
      setOnline(false);
      await press(button(TRY_OFFLINE));

      expect(held).toEqual(PEOPLE);
      expect(refused.page).toContain(ERROR);
      expect(after500).toEqual([]);
      expect(shown()).toContain("You're offline");
      expect(seenSince(PEOPLE)).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given Team is refused with an invite open (%s), then its panel closes and stays closed",
    async (code) => {
      const before = Object.fromEntries(READS.map((route) => [route, api.answers[route]]));
      await openTeam();
      await pressRow("Luis Perez");
      const held = title();

      const refused = await refuse(setReads, code);
      Object.assign(api.answers, before);
      await askAgain();

      expect(held).toBe("Luis Perez");
      expect(refused.panel).toBe("");
      expect(heldPeople()).toEqual(PEOPLE);
      expect(panels()).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given Team is refused with a past member's erase open (%s), then it closes and stays closed",
    async (code) => {
      const before = Object.fromEntries(READS.map((route) => [route, api.answers[route]]));
      const confirm = () => document.querySelector('[role="alertdialog"]');
      await openTeam();
      await press(button("Erase Jordan's data"));
      const held = words(confirm()).includes("Jordan");

      await refuse(setReads, code);
      const refused = confirm();
      Object.assign(api.answers, before);
      await askAgain();

      expect(held).toBe(true);
      expect(refused).toBeNull();
      expect(heldPeople()).toEqual(PEOPLE);
      expect(confirm()).toBeNull();
    },
  );

  it.each(REFUSALS)(
    "Given a change of a tech is refused (%s), when Try again is pressed offline, then no member shows",
    async (code) => {
      await openTeam();
      await pressRow("Dani Reyes");
      const held = heldPeople();
      await share("Business default").press();
      // The person's access is gone, so the reads after it are refused too.
      api.answers.setMemberPercent = () => refusal(code);
      setReads(() => refusal(code));
      await press(inDialog("Save share"));
      const hidden = heldPeople();
      setOnline(false);

      await press(button(TRY_OFFLINE));

      expect(held).toEqual(PEOPLE);
      expect(hidden).toEqual([]);
      expect(shown()).toContain("You're offline");
      expect(heldPeople()).toEqual([]);
    },
  );
});
