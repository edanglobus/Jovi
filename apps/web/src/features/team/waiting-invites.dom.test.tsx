// Spec: agent-os/specs/2026-12-23-0045-web-invite-form-panel (B479): Waiting list. The whole Team page
// in the shell; the API is a fake that refuses as the real one does (test/invites.fake.ts). Now is
// 2:10 PM, Tuesday Dec 22 2026, Chicago. Luis was invited by WhatsApp on Dec 20, Tom by email on Dec 14.
// Design: design/v4/invite-tech/web-invite-ready.png (the table), phone-waiting-invite.png (one invite).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { browser, readText } from "../../../test/browser-ways.fake";
import {
  field,
  inPanel,
  LUIS_TYPED,
  openWaiting,
  panel,
  panelTitle,
  panelWords,
  pickedWay,
  pickWay,
  pressMain,
  setUp,
  tearDown,
  typeIn,
  waitingList,
  waitingRow,
  waitingRows,
} from "../../../test/invite-panel.fake";
import {
  inviteWorld,
  LUIS_PHONE,
  TOM_EMAIL,
  tomsInvite,
  waitingInvite,
} from "../../../test/invites.fake";
import {
  A,
  host,
  named,
  sentTo,
  setWindowWidth,
  shown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { confirm, openPage, press, world } from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeEach(setUp);
afterEach(tearDown);

const sendAgain = (name: string) =>
  [...waitingRow(name).querySelectorAll("button")].find((one) => words(one) === "Send again");
const calls = () => [...sentTo("resendInvite"), ...sentTo("cancelInvite")];
const inConfirm = (name: string) => named(confirm() ?? document.createElement("p"), name);
async function openTom() {
  await openPage("/team");
  await openWaiting("Tom Nguyen");
}
async function cancelTom() {
  await pressMain("Cancel invite");
  await press(inConfirm("Cancel invite"));
}

describe("the waiting list", () => {
  it("Given waiting invites, when Team shows, then they are in their own table above the team, each with its phone or email, share, channel and days left", async () => {
    waitingInvite();
    tomsInvite({ sentAt: "2026-12-22T18:00:00.000Z", techPercent: 40 });

    await openPage("/team");

    const team = [...host.querySelectorAll("table")].find((one) => words(one).includes("Dani"));
    const order = team && waitingList()?.compareDocumentPosition(team);
    expect(waitingRows().map(words)).toEqual([
      expect.stringMatching(/Tom Nguyen ?tom@example\.com ?40% ?Email ?7 days left/),
      expect.stringMatching(/Luis Perez ?\(512\) 555-0163 ?35% ?WhatsApp ?5 days left/),
    ]);
    expect(team).not.toBe(waitingList());
    expect(order).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(words(team)).not.toMatch(/Tom Nguyen|Luis Perez/);
  });

  it('Given an invite with no channel (an installed app), then Sent by reads "Link"', async () => {
    waitingInvite({ channel: null });

    await openPage("/team");

    expect(words(waitingRow("Luis Perez"))).toMatch(/35% ?Link ?5 days left/);
  });

  it('Given an expired invite, then it reads "Email, expired" with Send again; given a link runs out while the page is open, then it turns expired', async () => {
    tomsInvite();
    waitingInvite({ channel: "text", expiresAt: "2026-12-22T20:11:30.000Z" });
    await openPage("/team");
    const tom = words(waitingRow("Tom Nguyen"));
    const luisBefore = { words: words(waitingRow("Luis Perez")), again: sendAgain("Luis Perez") };

    // In two steps: the page moves its clock once per wait.
    await wait(70_000);
    await wait(60_000);

    expect(tom).toContain("Email, expired");
    expect(tom).not.toMatch(/days? left/);
    expect(sendAgain("Tom Nguyen")).toBeDefined();
    expect(luisBefore.words).toContain("1 day left");
    expect(luisBefore.again).toBeUndefined();
    expect(words(waitingRow("Luis Perez"))).toContain("Text, expired");
    expect(sendAgain("Luis Perez")).toBeDefined();
  });

  it('Given less than a day left, then it reads "1 day left"', async () => {
    waitingInvite({ expiresAt: "2026-12-22T23:00:00.000Z" });

    await openPage("/team");

    expect(words(waitingRow("Luis Perez"))).toContain("1 day left");
  });

  it("Given a row or Send again is pressed, then the panel names the person, the day of the invite and the day its link ends, with the contact filled in, and nothing is sent yet", async () => {
    tomsInvite();
    waitingInvite();
    await openPage("/team");

    await press(sendAgain("Tom Nguyen"));
    const tom = { title: panelTitle(), words: panelWords(), way: pickedWay() };
    const email = field("Email").value;
    await pressMain("Close");
    await openWaiting("Luis Perez");

    expect(tom).toMatchObject({ title: "Tom Nguyen", way: "Email" });
    expect(tom.words).toContain("Invited by email on Dec 14. The link expired on Dec 21.");
    expect(tom.words).toContain("The old link stops working.");
    expect(email).toBe(TOM_EMAIL);
    expect(panelTitle()).toBe("Luis Perez");
    expect(panelWords()).toContain("Dec 20");
    expect(panelWords()).toContain("works until Dec 27");
    expect(pickedWay()).toBe("WhatsApp");
    expect(field("Mobile phone").value.replace(/\D/g, "")).toMatch(/^1?5125550163$/);
    expect(inPanel("Send a new link")).toBeDefined();
    expect(calls()).toEqual([]);
    expect(browser.tabs).toEqual([]);
  });

  it("Given Send a new link, then the invite is resent with the picked channel and the contact in the field, and the ready state shows", async () => {
    const tom = tomsInvite();
    await openTom();
    await pickWay("Text");
    await typeIn("Mobile phone", LUIS_TYPED);

    await pressMain("Send a new link");

    expect(sentTo("resendInvite").map(({ input }) => input)).toEqual([
      {
        params: { inviteId: tom.id },
        body: { businessId: A, channel: "text", phone: LUIS_PHONE },
      },
    ]);
    expect(panelTitle()).toBe("Invite ready");
    expect(panelWords()).toContain("Did the message to Tom go out?");
    expect(readText(browser.texts[0]).body).toContain(String(inviteWorld.rows.at(-1)?.link));
    expect(waitingRows().map(words)).toEqual([
      expect.stringMatching(/Tom Nguyen ?\(512\) 555-0163 ?35% ?Text ?7 days left/),
    ]);
  });

  it("Given Cancel invite, when it is confirmed, then `cancelInvite` is sent once, the panel closes and the invite leaves the list; Keep invite sends nothing", async () => {
    const tom = tomsInvite();
    waitingInvite();
    await openTom();

    await pressMain("Cancel invite");
    const asks = words(confirm());
    await press(inConfirm("Keep invite"));
    const kept = { asked: calls().length, title: panelTitle(), confirm: confirm() };
    await cancelTom();

    expect(asks).toContain("Cancel Tom's invite?");
    expect(asks).toContain("The link stops working. You can invite Tom again.");
    expect(kept).toEqual({ asked: 0, title: "Tom Nguyen", confirm: null });
    expect(calls().map(({ id, input }) => ({ id, input }))).toEqual([
      { id: "cancelInvite", input: { params: { inviteId: tom.id }, body: { businessId: A } } },
    ]);
    expect(panel()).toBeNull();
    expect(confirm()).toBeNull();
    expect(waitingRows()).toHaveLength(1);
    expect(shown()).not.toContain("Tom Nguyen");
  });

  it("Given a cancel fails, then the dialog stays and says why", async () => {
    tomsInvite();
    await openTom();
    world.fails.cancelInvite = "service_unavailable";

    await cancelTom();
    const failed = words(confirm());
    world.fails = {};
    await press(inConfirm("Cancel invite"));

    expect(failed).toContain("Cancel Tom's invite?");
    expect(failed).toContain("Check your connection and try again.");
    expect(sentTo("cancelInvite")).toHaveLength(2);
    expect(confirm()).toBeNull();
    expect(shown()).not.toContain("Tom Nguyen");
  });

  it.each([
    ["resend", "used", "Tom already joined."],
    ["resend", "gone", "This invite is no longer there."],
    ["cancel", "used", "Tom already joined."],
    ["cancel", "404", "This invite is no longer there."],
  ] as const)(
    "Given `invite_used` or a 404 on a resend or cancel, then it says so and the team is read again, still on screen (%s, %s)",
    async (action, state, line) => {
      const tom = tomsInvite();
      await openTom();
      // Another owner, or Tom himself, was faster.
      if (state === "404") inviteWorld.rows = [];
      else tom.state = state;
      const before = [sentTo("listMembers").length, sentTo("listInvites").length];

      if (action === "resend") await pressMain("Send a new link");
      else await cancelTom();

      expect(calls()).toHaveLength(1);
      expect(shown()).toContain(line);
      expect(sentTo("listMembers").length).toBeGreaterThan(before[0] ?? 0);
      expect(sentTo("listInvites").length).toBeGreaterThan(before[1] ?? 0);
      expect(words(host)).toContain("Dani Reyes");
      expect(waitingList()).toBeNull();
    },
  );

  it("Given no invites, then there is no waiting table; given no techs either, then Team has one line and Invite a tech", async () => {
    tomsInvite();
    await openPage("/team");
    const withTom = waitingList();
    inviteWorld.rows = [];
    await openPage("/team");
    const withTechs = { list: waitingList(), firstTech: /first tech/i.test(shown()) };
    world.members[A] = (world.members[A] ?? []).filter((one) => one.manages);

    await openPage("/team");

    expect(withTom).not.toBeNull();
    expect(withTechs).toEqual({ list: null, firstTech: false });
    expect(waitingList()).toBeNull();
    expect(words(host).match(/first tech/gi)).toHaveLength(1);
    expect(named(host, "Invite a tech")).toBeDefined();
  });

  it("Given a 390 px window, then each waiting invite is a card with the same facts and Send again", async () => {
    tomsInvite();
    waitingInvite();
    setWindowWidth(390);

    await openPage("/team");

    const [luis, tom] = waitingRows();
    expect([luis?.tagName, tom?.tagName]).toEqual(["LI", "LI"]);
    for (const fact of ["Luis Perez", LUIS_TYPED, "35%", "WhatsApp", "5 days left"]) {
      expect(words(luis)).toContain(fact);
    }
    for (const fact of ["Tom Nguyen", TOM_EMAIL, "35%", "Email, expired", "Send again"]) {
      expect(words(tom)).toContain(fact);
    }
    await press(sendAgain("Tom Nguyen"));
    expect(panelTitle()).toBe("Tom Nguyen");
  });
});
