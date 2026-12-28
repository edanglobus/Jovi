// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites (B480), "Team", "Waiting invite" (which invite the
// address names) and "Permissions" (the reads). Assumed door of team.ts:
//   teamReadOptions({ call, businessId, canOpen, isFront }): the query under ["team", businessId]; its data
//     is { members, invites, businessName }, the name null when it can't be read
//   inviteFactsOptions({ call, businessId, canOpen }): { businessName, defaultPercent }, each null when not read
//   teamView({ read: { data, errorCode, isPending }, now, canOpen, businessId }) by `kind`: loading,
//     refused { text }, failed { retry }, or ready { subtitle, invite, offline, waiting, techs, empty }
//   openedInvite({ data, errorCode, isPending }, inviteId) by `kind`: loading, refused, failed, gone { text },
//     or found { invite }; keepOpened(held, opened): the invite an open sheet holds on to
//   A refused read (403, `no_business`, 404) is an answer, { refused: code }, so it takes the old one's place
import type { PendingInvite, TeamMember } from "@jovi/shared";
import { codeOf } from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  avi,
  BUSINESS,
  BUSINESS_NAME,
  carlos,
  dani,
  fail,
  fakeCall,
  LUIS_INVITE,
  luisInvite,
  member,
  mike,
  NOW,
  noAnswer,
  OTHER_BUSINESS,
  ok,
  settle,
  TOM_EMAIL,
  TOM_INVITE,
  tomInvite,
} from "./fake-team";
import {
  inviteFactsOptions,
  keepOpened,
  openedInvite,
  type Read,
  teamReadOptions,
  teamView,
} from "./team";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const fromNow = (ms: number) => new Date(NOW.getTime() + ms);

interface Team {
  members: TeamMember[];
  invites: PendingInvite[];
  businessName: string | null;
}
const team = (parts: Partial<Team> = {}): Team => ({
  members: [avi, dani, mike, carlos],
  invites: [luisInvite(), tomInvite()],
  businessName: BUSINESS_NAME,
  ...parts,
});
const read = (parts: Partial<Read> = {}): Read => ({
  data: team(),
  errorCode: null,
  isPending: false,
  ...parts,
});
const viewOf = (parts: Partial<Read> = {}, now = NOW, canOpen = true) =>
  teamView({ read: read(parts), now, canOpen, businessId: BUSINESS });
/** The view once the team was read. */
function readyView(parts: Partial<Read> = {}, now = NOW) {
  const view = viewOf(parts, now);
  if (view.kind !== "ready") throw new Error(`the page is ${view.kind}`);
  return view;
}
const waitingLines = (invites: PendingInvite[], now = NOW) =>
  readyView({ data: team({ invites }) }, now).waiting?.rows.map(({ line }) => line);

const answers = () => ({
  listMembers: [ok({ members: [avi, dani] })],
  listInvites: [ok({ invites: [luisInvite()] })],
  listMyBusinesses: [
    ok({
      businesses: [
        { id: OTHER_BUSINESS, name: "Fast Fix" },
        { id: BUSINESS, name: BUSINESS_NAME },
      ],
    }),
  ],
  getBusinessSplit: [ok({ split: { businessId: BUSINESS, defaultTechPercent: 40 } })],
});

function openPage(fake: ReturnType<typeof fakeCall>, canOpen = true) {
  const client = new QueryClient();
  const options = (isFront: boolean) => ({
    ...teamReadOptions({ call: fake.call, businessId: BUSINESS, canOpen, isFront }),
    retry: false,
  });
  const page = new QueryObserver(client, options(true));
  const close = page.subscribe(() => undefined);
  const reads = () => fake.routes().filter((route) => route === "listInvites").length;
  return {
    client,
    page,
    close,
    reads,
    front: (isFront: boolean) => page.setOptions(options(isFront)),
  };
}

describe("who is waiting", () => {
  it('Given waiting invites, then each has its name, "By text", "By WhatsApp", "By email" or "By link", and its days left, in the API\'s order', () => {
    const invites = [
      luisInvite({ expiresAt: fromNow(6 * DAY).toISOString() }),
      tomInvite({ expired: false, expiresAt: fromNow(3 * DAY).toISOString() }),
      luisInvite({ id: "c", name: "Ana Diaz", channel: "text" }),
      luisInvite({ id: "d", name: "Ben Ali", channel: null }),
    ];

    const { waiting } = readyView({ data: team({ invites }) });

    expect(waiting?.title).toBe("Waiting to join");
    expect(waiting?.rows.map(({ name, line }) => [name, line])).toEqual([
      ["Luis Perez", "By WhatsApp · 6 days left"],
      ["Tom Nguyen", "By email · 3 days left"],
      ["Ana Diaz", "By text · 7 days left"],
      ["Ben Ali", "By link · 7 days left"],
    ]);
    expect(waiting?.rows.map(({ again }) => again)).toEqual([null, null, null, null]);
  });

  it('Given an expired invite, then it reads "By email · link expired" in the warning tone with Send again; given a link runs out while the page is open, then it turns expired', () => {
    const invites = [tomInvite(), luisInvite({ expiresAt: fromNow(2 * MINUTE).toISOString() })];
    const rows = (now: Date) => readyView({ data: team({ invites }) }, now).waiting?.rows ?? [];

    const [tom, luisBefore] = rows(NOW);
    const [, luisAfter] = rows(fromNow(2 * MINUTE));

    expect(tom).toMatchObject({
      line: "By email · link expired",
      tone: "warning",
      again: "Send again",
    });
    expect(luisBefore).toMatchObject({ line: "By WhatsApp · 1 day left", again: null });
    expect(luisBefore?.tone).not.toBe("warning");
    expect(luisAfter).toMatchObject({
      line: "By WhatsApp · link expired",
      tone: "warning",
      again: "Send again",
    });
  });

  it('Given an invite made this minute, then it reads "7 days left", never 8; given less than a day left, then "1 day left"', () => {
    const lines = [-59_000, 0, 7 * DAY - 2 * MINUTE].map((ms) =>
      waitingLines([luisInvite()], fromNow(ms)),
    );

    expect(lines).toEqual([
      ["By WhatsApp · 7 days left"],
      ["By WhatsApp · 7 days left"],
      ["By WhatsApp · 1 day left"],
    ]);
  });

  it("Given a row or Send again is pressed, then the waiting invite opens with only its id in the address, and nothing is sent", () => {
    // Send again has no address of its own: the whole row opens it.
    const hrefs = readyView().waiting?.rows.map(({ href }) => href);

    expect(hrefs).toEqual([
      `/team/invite/${BUSINESS}?inviteId=${LUIS_INVITE}`,
      `/team/invite/${BUSINESS}?inviteId=${TOM_INVITE}`,
    ]);
  });
});

describe("techs", () => {
  it('Given members, then Techs lists those who do not manage, with phone and the percent in use; a turned off one says so and is not counted in "3 techs"', () => {
    const off = member(4, { name: "Sam Ortiz", phone: "+15125550100", active: false });

    const view = readyView({ data: team({ members: [avi, dani, mike, carlos, off] }) });

    const rows = view.techs?.rows.map(({ name, line, percent }) => [name, line, percent]);
    expect(view.techs?.title).toBe("Techs");
    expect(view.techs?.share).toBe("Their share");
    expect(rows).toEqual([
      ["Dani Reyes", "512-555-0142", "35%"],
      ["Mike Tan", "512-555-0178", "35%"],
      ["Carlos Mendez", "512-555-0119", "40%"],
      ["Sam Ortiz", expect.stringContaining("Turned off"), "35%"],
    ]);
    expect(view.subtitle).toBe("Bright Home Services · 3 techs");
  });

  it('Given the business name can\'t be read, then it reads "3 techs"; given no techs, then the name alone', () => {
    const noName = readyView({ data: team({ businessName: null }) });
    const noTechs = readyView({ data: team({ members: [avi] }) });

    expect(noName.subtitle).toBe("3 techs");
    expect(noTechs.subtitle).toBe(BUSINESS_NAME);
    expect(noTechs.techs).toBeNull();
    expect(noTechs.empty).toBeNull();
  });

  it("Given a tech with no name, then their phone is the title", () => {
    const { techs } = readyView({ data: team({ members: [member(1, { name: null })] }) });

    expect(techs?.rows.map(({ name }) => name)).toEqual(["512-555-0142"]);
  });

  it('Given a tech with no phone, then the line is "Turned off" or nothing; given no name too, then the title is "No name"', () => {
    const members = [
      member(1, { phone: null }),
      member(2, { phone: null, active: false }),
      member(3, { name: null, phone: null }),
      member(4, { name: null, phone: null, active: false }),
    ];

    const { techs } = readyView({ data: team({ members }) });

    expect(techs?.rows.map(({ name, line }) => [name, line])).toEqual([
      ["Dani Reyes", null],
      ["Dani Reyes", "Turned off"],
      ["No name", null],
      ["No name", "Turned off"],
    ]);
  });

  it("Given no techs and no invites, then Team has one line and Invite a tech", () => {
    const empty = readyView({ data: team({ members: [avi], invites: [] }) });
    const full = readyView();
    const form = `/team/invite/${BUSINESS}`;

    expect(empty.empty).toEqual({
      line: expect.any(String),
      action: { label: "Invite a tech", href: form },
    });
    expect([empty.waiting, empty.techs, empty.invite]).toEqual([null, null, null]);
    expect(full.empty).toBeNull();
    expect(full.invite).toEqual({ label: "Invite", href: form });
  });
});

describe("the read", () => {
  it("Given Team opens, then the members, the invites and the business name of that business are read", async () => {
    const fake = fakeCall(answers());
    const { page, close } = openPage(fake);

    await settle();
    close();

    const asked = Object.fromEntries(fake.sent.map(({ route, input }) => [route, input.query]));
    expect(page.getCurrentResult().data).toEqual({
      members: [avi, dani],
      invites: [luisInvite()],
      businessName: BUSINESS_NAME,
    });
    expect(asked).toMatchObject({
      listMembers: { businessId: BUSINESS },
      listInvites: { businessId: BUSINESS },
    });
  });

  it("Given only the business name can't be read, then the team still shows; given the members or the invites can't, then the read failed", async () => {
    const codes = [];
    for (const route of ["listMyBusinesses", "listMembers", "listInvites"]) {
      const { page, close } = openPage(fakeCall({ ...answers(), [route]: [noAnswer()] }));
      await settle();
      const { data, error } = page.getCurrentResult();
      codes.push(data && "members" in data ? data.businessName : codeOf(error));
      close();
    }

    expect(codes).toEqual([null, "service_unavailable", "service_unavailable"]);
  });

  // The invite changes themselves: invite-flow.test.ts ("the team is read again").
  it("Given an invite was made, sent again or canceled, or the page comes to the front, then the team is read again", async () => {
    const { client, close, reads, front } = openPage(fakeCall(answers()));
    await settle();
    const opened = reads();

    await client.invalidateQueries({ queryKey: ["team", BUSINESS] });
    const changed = reads();
    front(false);
    await settle();
    const inBack = reads();
    front(true);
    await settle();
    const inFront = reads();
    close();

    expect([opened, changed, inBack, inFront]).toEqual([1, 2, 2, 3]);
  });

  it("Given Team is closed, then its names and phones leave memory", async () => {
    const { client, close } = openPage(fakeCall(answers()));
    await settle();

    close();
    await settle();

    expect(client.getQueryCache().getAll()).toEqual([]);
  });

  it("Given the phone is offline with a team read before, then it stays with an offline line; given a failed first read, then there is Try again", () => {
    const online = readyView();
    const offline = readyView({ errorCode: "service_unavailable" });
    const failed = ["service_unavailable", "internal_error"].map((errorCode) =>
      viewOf({ data: undefined, errorCode }),
    );
    const loading = viewOf({ data: undefined, isPending: true });

    expect(online.offline).toBeNull();
    expect(offline.offline).toMatch(/offline/i);
    expect(offline.waiting).toEqual(online.waiting);
    expect(offline.techs).toEqual(online.techs);
    expect(failed).toEqual([
      expect.objectContaining({ kind: "failed", retry: "Try again" }),
      expect.objectContaining({ kind: "failed", retry: "Try again" }),
    ]);
    expect(loading.kind).toBe("loading");
  });
});

describe("the invite in the address", () => {
  it("Given an id that is in the list, then that invite opens; while the list is read, then it waits", () => {
    const found = openedInvite(read(), TOM_INVITE);
    const loading = openedInvite(read({ data: undefined, isPending: true }), TOM_INVITE);

    expect(found).toEqual({ kind: "found", invite: tomInvite() });
    expect(loading.kind).toBe("loading");
  });

  it("Given an id that is not in the list, then the sheet says the invite is no longer there and sends nothing", () => {
    const opened = openedInvite(read({ data: team({ invites: [luisInvite()] }) }), TOM_INVITE);

    // No invite is given, so there is nothing to send with.
    expect(opened).toEqual({ kind: "gone", text: "This invite is no longer there." });
  });
});

describe("permissions", () => {
  it("Given a person with no `team.manage` in the business of the address, when Team or the invite sheet opens, then nothing is asked and it says the owner manages the team", async () => {
    const fake = fakeCall(answers());
    const { client, close } = openPage(fake, false);
    const facts = new QueryObserver(
      client,
      inviteFactsOptions({ call: fake.call, businessId: BUSINESS, canOpen: false }),
    );
    const closeSheet = facts.subscribe(() => undefined);

    await settle();
    close();
    closeSheet();
    const view = viewOf({ data: undefined, isPending: true }, NOW, false);

    expect(fake.sent).toEqual([]);
    expect(view).toMatchObject({ kind: "refused", text: "The owner manages the team" });
  });

  it("Given the owner of A who is a tech in B, then every read is only asked for A", async () => {
    const fake = fakeCall(answers());
    const { client, close } = openPage(fake);

    const facts = await client.fetchQuery(
      inviteFactsOptions({ call: fake.call, businessId: BUSINESS, canOpen: true }),
    );
    await settle();
    close();

    expect(facts).toEqual({ businessName: BUSINESS_NAME, defaultPercent: 40 });
    expect(fake.routes()).toContain("getBusinessSplit");
    expect(JSON.stringify(fake.sent)).toContain(BUSINESS);
    expect(JSON.stringify(fake.sent)).not.toContain(OTHER_BUSINESS);
  });

  it("Given the name or the default share can't be read, then the form still opens, without it", async () => {
    const refused = { listMyBusinesses: [noAnswer()], getBusinessSplit: [fail("internal_error")] };
    const { call } = fakeCall({ ...answers(), ...refused });

    const facts = await new QueryClient().fetchQuery(
      inviteFactsOptions({ call, businessId: BUSINESS, canOpen: true }),
    );

    expect(facts).toEqual({ businessName: null, defaultPercent: null });
  });

  const REFUSED = ["forbidden", "permission_denied", "no_business", "not_found"];
  const PERSONAL = new RegExp(`Luis|Tom|Dani|555-?01\\d\\d|${TOM_EMAIL}|${BUSINESS_NAME}`);

  it.each(
    REFUSED.flatMap((code) => [["listMembers", code] as const, ["listInvites", code] as const]),
  )(
    "Given a team that was read, when a read is refused and the next one is offline, then no name, phone, email or link stays on screen or in memory (%s, %s)",
    async (route, code) => {
      const fake = fakeCall({
        ...answers(),
        [route]: [...(answers()[route] ?? []), fail(code, 403), noAnswer()],
      });
      const { client, page, close } = openPage(fake);
      const shown = () => {
        const { data, error, isPending } = page.getCurrentResult();
        const now: Read = { data, errorCode: error ? codeOf(error) : null, isPending };
        const view = teamView({ read: now, now: NOW, canOpen: true, businessId: BUSINESS });
        return { view, sheet: openedInvite(now, LUIS_INVITE) };
      };
      await settle();
      const first = shown();
      let held = keepOpened(null, first.sheet);
      const before = held;

      const after = [];
      for (const _ of ["refused", "offline"]) {
        await page.refetch();
        const { view, sheet } = shown();
        held = keepOpened(held, sheet);
        after.push({ view, sheet, held });
      }
      const kept = JSON.stringify([
        after,
        client
          .getQueryCache()
          .getAll()
          .map(({ state }) => state.data),
      ]);
      close();

      const refused = { kind: "refused", text: "The owner manages the team" };
      expect([first.view.kind, before]).toEqual(["ready", luisInvite()]);
      expect(after).toEqual([
        { view: refused, sheet: refused, held: null },
        { view: refused, sheet: refused, held: null },
      ]);
      expect(kept).not.toMatch(PERSONAL);
    },
  );

  it("Given an open sheet, when its invite leaves the list or a read fails, then it keeps the invite", () => {
    const gone = openedInvite(read({ data: team({ invites: [] }) }), TOM_INVITE);
    const failed = openedInvite(read({ data: undefined, errorCode: "internal_error" }), TOM_INVITE);

    expect([gone, failed].map((opened) => keepOpened(tomInvite(), opened))).toEqual([
      tomInvite(),
      tomInvite(),
    ]);
  });

  it.each(REFUSED)(
    "Given the read of the default share is refused (%s), then the facts say so and hold nothing else",
    async (code) => {
      const { call } = fakeCall({ ...answers(), getBusinessSplit: [fail(code, 403)] });

      const facts = await new QueryClient().fetchQuery(
        inviteFactsOptions({ call, businessId: BUSINESS, canOpen: true }),
      );

      expect(facts).toEqual({ refused: code });
    },
  );
});
