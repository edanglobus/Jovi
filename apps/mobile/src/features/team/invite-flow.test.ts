// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites (B480), "Form", "Sending", "Ready", "Waiting invite" and
// "Permissions". Assumed door of invite-flow.ts:
//   createInviteFlow({ call, client, businessId, invite, facts, now, mayManage, openUrl, share, alert, close })
//     invite: the waiting invite that was opened, or null for the form
//     facts(): { businessName, defaultPercent, timeZone } as read so far; mayManage(): still signed in, with team.manage here
//     openUrl(url), share({ message }): the phone's own, may refuse; alert(title, body); close(): closes the sheet
//   setName, setContact, pickChannel, pickShare("follow" | "custom"), stepShare(1 | -1)
//   press(): the main button; way(key): a way of the ready step; headPress(): the link beside the title
//   askCancel(), keepInvite(), confirmCancel(); open(), leave(): the sheet is on screen, was closed
//   refuse(): a read said the access is gone
//   state(), subscribe(fn) for React, and view(), all that the sheet draws:
//     step ("form" | "again" | "ready" | "ended" | "refused"), title, line, head { label, disabled }, failed, note,
//     name { label, value, error }, sendBy { label, options, value }, contact { kind, label, value, error },
//     share { label, follow, custom } (props of ShareChoices), message { title, body }, person { name, line },
//     ways [{ key, label, disabled }], main { label, loading }, cancel { label, disabled, dialog }
//     (a part that does not show is null, ways is empty)
import { type InviteChannel, type PendingInvite, splitPhone } from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BUSINESS,
  BUSINESS_NAME,
  fail,
  fakeCall,
  LUIS_EMAIL,
  LUIS_PHONE,
  later,
  linkOf,
  luisInvite,
  made,
  madeId,
  NOW,
  noAnswer,
  ok,
  settle,
  TOM_EMAIL,
  TOM_INVITE,
  tomInvite,
  ZONE,
} from "./fake-team";
import { createInviteFlow } from "./invite-flow";

const TYPED_PHONE = "512-555-0163";
const MESSAGE = "Bright Home Services invited you to join the team on Servlex:";
const byWhatsApp = { channel: "whatsapp", phone: LUIS_PHONE } as const;
const byText = { channel: "text", phone: LUIS_PHONE } as const;
const byEmail = { channel: "email", email: LUIS_EMAIL } as const;
const OWNER_MANAGES = "The owner manages the team";
const digits = (text: string | undefined) => text?.replace(/\D/g, "");
/** The phone or its link, a name or an email of anyone in these tests. A bare 555 is also in some timestamps. */
const PERSONAL = /Luis|Tom|Perez|Nguyen|555-?01\d\d|@example|#t=/;

const closers: (() => void)[] = [];
afterEach(() => {
  for (const close of closers.splice(0)) close();
});

interface Given {
  invite?: PendingInvite;
  businessName?: string | null;
  defaultPercent?: number | null;
  mayManage?: () => boolean;
  openUrl?: () => Promise<unknown>;
  share?: () => Promise<unknown>;
}
async function setUp(answers: Parameters<typeof fakeCall>[0] = {}, given: Given = {}) {
  const fake = fakeCall(answers);
  const client = new QueryClient();
  // Team is open under the sheet.
  const readTeam = vi.fn(async () => 1);
  const page = new QueryObserver(client, { queryKey: ["team", BUSINESS], queryFn: readTeam });
  closers.push(page.subscribe(() => undefined));
  await settle();
  const openUrl = vi.fn<(url: string) => Promise<unknown>>(given.openUrl ?? (async () => true));
  const share = vi.fn<(content: { message: string }) => Promise<unknown>>(
    given.share ?? (async () => undefined),
  );
  const alert = vi.fn<(title: string, body: string) => void>();
  const close = vi.fn();
  const flow = createInviteFlow({
    call: fake.call,
    client,
    businessId: BUSINESS,
    invite: given.invite ?? null,
    facts: () => ({
      businessName: given.businessName === undefined ? BUSINESS_NAME : given.businessName,
      defaultPercent: given.defaultPercent === undefined ? 35 : given.defaultPercent,
      timeZone: ZONE,
    }),
    now: () => NOW,
    mayManage: given.mayManage ?? (() => true),
    openUrl,
    share,
    alert,
    close,
  });
  flow.open();
  return {
    ...fake,
    flow,
    openUrl,
    share,
    alert,
    close,
    /** How many times Team was read again since the sheet opened. */
    readAgain: async () => {
      await settle();
      return readTeam.mock.calls.length - 1;
    },
    opened: () => openUrl.mock.calls.map(([url]) => url),
    /** All the sheet draws, and all that is kept anywhere. */
    drawn: () => JSON.stringify(flow.view()),
    kept: () =>
      JSON.stringify([
        flow.view(),
        flow.state(),
        client
          .getQueryCache()
          .getAll()
          .map(({ queryKey, state }) => [queryKey, state]),
        client
          .getMutationCache()
          .getAll()
          .map(({ state }) => state),
      ]),
  };
}
type SetUp = Awaited<ReturnType<typeof setUp>>;
type Flow = SetUp["flow"];

function fill(flow: Flow, channel: InviteChannel, contact?: string) {
  flow.setName("Luis Perez");
  flow.pickChannel(channel);
  flow.setContact(contact ?? (channel === "email" ? LUIS_EMAIL : TYPED_PHONE));
}
/** An invite that is ready, sent the given way as answer 1, then `more` for each resend. */
async function ready(
  to: typeof byWhatsApp | typeof byText | typeof byEmail,
  more: Parameters<typeof fakeCall>[0][string] = [],
  given: Given = {},
) {
  const sheet = await setUp({ createInvite: [made(1, to)], resendInvite: more }, given);
  fill(sheet.flow, to.channel);
  await sheet.flow.press();
  return sheet;
}
const wayLabels = (flow: Flow) => flow.view().ways.map(({ label }) => label);
const areOff = (flow: Flow) => flow.view().ways.map(({ disabled }) => disabled);

const readWhatsApp = (address: string | undefined) => {
  const url = new URL(address ?? "about:blank");
  return { to: `${url.origin}${url.pathname}`, text: url.searchParams.get("text") };
};
const readSms = (address: string | undefined) => {
  const [to, body] = (address ?? "").split("?&body=");
  return { to, text: decodeURIComponent(body ?? "") };
};

describe("form", () => {
  it("Given the form opens, then it has Name, Send it by with Text picked, Mobile phone and Tech share with Business default picked", async () => {
    const { flow, sent } = await setUp();

    const view = flow.view();

    expect(view).toMatchObject({
      step: "form",
      title: "Invite a tech",
      head: { label: "Cancel" },
      name: { label: "Name", value: "", error: null },
      sendBy: { label: "Send it by", value: "text" },
      contact: { kind: "phone", label: "Mobile phone", value: "", error: null },
      share: {
        label: "Tech share",
        follow: { label: "Business default", picked: true },
        custom: { label: "Only for them", picked: false },
      },
      main: { label: "Open Messages", loading: false },
      note: "You press send there. The link works once, for 7 days.",
      cancel: null,
    });
    expect(view.sendBy?.options).toEqual([
      { value: "text", label: "Text" },
      { value: "whatsapp", label: "WhatsApp" },
      { value: "email", label: "Email" },
    ]);
    expect(sent).toEqual([]);
  });

  it('Given Email is picked, then the field asks for an email and the button is "Send email invite"; Text and WhatsApp ask for a phone, with "Open Messages" and "Open WhatsApp"', async () => {
    const { flow } = await setUp();
    const shown = (channel: InviteChannel) => {
      flow.pickChannel(channel);
      const { contact, main, note } = flow.view();
      return [contact?.kind, contact?.label, main?.label, note];
    };

    const views = (["email", "text", "whatsapp"] as const).map(shown);

    const pressThere = "You press send there. The link works once, for 7 days.";
    expect(views).toEqual([
      ["email", "Email", "Send email invite", "The link works once, for 7 days."],
      ["phone", "Mobile phone", "Open Messages", pressThere],
      ["phone", "Mobile phone", "Open WhatsApp", pressThere],
    ]);
  });

  it("Given a phone was typed, when Email and then Text is picked, then the phone is still there", async () => {
    const { flow } = await setUp();
    flow.setContact(TYPED_PHONE);

    flow.pickChannel("email");
    const empty = flow.view().contact?.value;
    flow.setContact(LUIS_EMAIL);
    flow.pickChannel("text");
    const phone = flow.view().contact?.value;
    flow.pickChannel("email");

    expect(empty).toBe("");
    expect(phone).toBe(TYPED_PHONE);
    expect(flow.view().contact?.value).toBe(LUIS_EMAIL);
  });

  it.each([
    ["text", "12"],
    ["whatsapp", ""],
    ["email", "luis@"],
  ] as const)(
    "Given an empty name and a bad phone or email, when the button is pressed, then each field says so and nothing is sent (%s)",
    async (channel, contact) => {
      const { flow, sent, opened } = await setUp();
      fill(flow, channel, contact);
      flow.setName("  ");

      await flow.press();

      const { name, contact: field, step } = flow.view();
      expect(name?.error).toEqual(expect.any(String));
      expect(field?.error).toMatch(channel === "email" ? /email/i : /phone/i);
      expect(step).toBe("form");
      expect(sent).toEqual([]);
      expect(opened()).toEqual([]);
    },
  );

  it('Given a 40% default, then Business default reads "40% of each job, after parts"; given it can\'t be read, then there is no number', async () => {
    const forty = await setUp({}, { defaultPercent: 40 });
    const unread = await setUp({}, { defaultPercent: null });

    expect(forty.flow.view().share?.follow.detail).toBe("40% of each job, after parts");
    expect(unread.flow.view().share?.follow.detail).toBe("Of each job, after parts");
  });

  it.each([
    [0, -60],
    [41, 6],
    [100, 80],
  ])(
    'Given Business default, when sent, then no `techPercent` is sent; given "Only for Luis" stepped to 0, 41 or 100, then that whole number is, never under 0 or over 100 (%i)',
    async (percent, steps) => {
      const byDefault = await ready(byText);
      const own = await setUp({ createInvite: [made(1, byText)] });
      fill(own.flow, "text");
      own.flow.pickShare("custom");
      for (let n = 0; n < Math.abs(steps); n++) own.flow.stepShare(steps > 0 ? 1 : -1);
      const { custom, follow } = own.flow.view().share ?? {};

      await own.flow.press();

      expect(byDefault.bodies("createInvite")).toEqual([
        { businessId: BUSINESS, name: "Luis Perez", channel: "text", phone: LUIS_PHONE },
      ]);
      expect(custom).toMatchObject({ label: "Only for Luis", picked: true, percent });
      expect(follow?.picked).toBe(false);
      expect(own.bodies("createInvite")).toMatchObject([{ techPercent: percent }]);
    },
  );

  it('Given Bright Home Services, then the message box names the business and Servlex, and no person, percent or link; given the name can\'t be read, then "Join our team on Servlex"', async () => {
    const { flow } = await setUp();
    const nameless = await setUp({}, { businessName: null });
    fill(flow, "text");

    const box = flow.view().message;
    flow.pickChannel("email");
    const forEmail = flow.view().message;

    expect(box).toEqual({ title: "Message, ready to send", body: `${MESSAGE} your join link` });
    expect(forEmail?.body).toBe("Join Bright Home Services on Servlex, with a Join button");
    expect(nameless.flow.view().message?.body).toBe("Join our team on Servlex: your join link");
  });
});

describe("sending", () => {
  it("Given WhatsApp, when the button is pressed, then the invite is made with channel `whatsapp`, and `wa.me` opens with the full number in digits and the message with the link", async () => {
    const { bodies, opened, readAgain } = await ready(byWhatsApp);

    expect(bodies("createInvite")).toEqual([
      { businessId: BUSINESS, name: "Luis Perez", ...byWhatsApp },
    ]);
    expect(opened().map(readWhatsApp)).toEqual([
      { to: "https://wa.me/15125550163", text: `${MESSAGE} ${linkOf(1)}` },
    ]);
    expect(await readAgain()).toBe(1);
  });

  // agent-os/specs/2026-12-26-1615-phone-any-country
  it("Given a phone in Israel as written at home, then the API and `wa.me` get it with its country", async () => {
    const abroad = { channel: "whatsapp", phone: "+972501234567" } as const;
    const { flow, bodies, opened } = await setUp({ createInvite: [made(1, abroad)] });
    fill(flow, "whatsapp", "+972 050-123-4567");
    await flow.press();

    expect(bodies("createInvite")).toEqual([
      { businessId: BUSINESS, name: "Luis Perez", ...abroad },
    ]);
    expect(readWhatsApp(opened()[0]).to).toBe("https://wa.me/972501234567");
  });

  it("Given Text, when the button is pressed, then the invite is made with channel `text`, and an `sms:` link opens with the number and the message with the link", async () => {
    const { bodies, opened } = await ready(byText);

    expect(bodies("createInvite")).toEqual([
      { businessId: BUSINESS, name: "Luis Perez", ...byText },
    ]);
    expect(opened().map(readSms)).toEqual([
      { to: `sms:${LUIS_PHONE}`, text: `${MESSAGE} ${linkOf(1)}` },
    ]);
  });

  it("Given Email, when the button is pressed, then the invite is made with channel `email` and no phone, and nothing opens", async () => {
    const { flow, bodies, opened, share } = await setUp({ createInvite: [made(1, byEmail)] });
    flow.setContact(TYPED_PHONE);
    fill(flow, "email");

    await flow.press();

    expect(bodies("createInvite")).toEqual([
      { businessId: BUSINESS, name: "Luis Perez", ...byEmail },
    ]);
    expect(opened()).toEqual([]);
    expect(share).not.toHaveBeenCalled();
    expect(flow.view().step).toBe("ready");
  });

  it.each([
    [byWhatsApp, "WhatsApp didn't open. Try another way."],
    [byText, "Messages didn't open. Try another way."],
  ])(
    "Given WhatsApp or Messages can't open, then the ready step says so and still offers every way",
    async (to, line) => {
      const { flow } = await ready(to, [], { openUrl: () => Promise.reject(new Error("no app")) });

      expect(flow.view()).toMatchObject({ step: "ready", failed: line });
      expect(areOff(flow)).toEqual([false, false, false, false]);
    },
  );

  it("Given the button is pressed twice, then one invite is made", async () => {
    const waiting = later();
    const { flow, routes, opened } = await setUp({ createInvite: [waiting.promise] });
    fill(flow, "whatsapp");

    const presses = [flow.press(), flow.press()];
    const isLoading = flow.view().main?.loading;
    waiting.answer(made(1, byWhatsApp));
    await Promise.all(presses);

    expect(isLoading).toBe(true);
    expect(routes()).toEqual(["createInvite"]);
    expect(opened()).toHaveLength(1);
  });

  it.each([
    [fail("already_member", 409), "This person is already on your team."],
    [
      fail("rate_limited", 429),
      "Too many invite emails today. Send it by text or WhatsApp, or try tomorrow.",
    ],
    [fail("validation_failed"), "Check the name and the phone or email."],
    [noAnswer(), "Check your connection and try again."],
  ])(
    "Given `already_member`, `rate_limited`, `validation_failed` or no answer, then its own line shows, every typed value stays and the button works again (%#)",
    async (answer, line) => {
      const { flow, bodies } = await setUp({ createInvite: [answer, made(1, byEmail)] });
      flow.setContact(TYPED_PHONE);
      fill(flow, "email");
      flow.pickShare("custom");
      flow.stepShare(1);

      await flow.press();
      const refused = flow.view();
      flow.pickChannel("text");
      const phone = flow.view().contact?.value;
      flow.pickChannel("email");
      await flow.press();

      expect(refused).toMatchObject({
        step: "form",
        failed: line,
        name: { value: "Luis Perez" },
        contact: { value: LUIS_EMAIL },
        share: { custom: { picked: true, percent: 36 } },
        main: { loading: false },
      });
      expect(phone).toBe(TYPED_PHONE);
      expect(bodies("createInvite")).toHaveLength(2);
      expect(flow.view().step).toBe("ready");
    },
  );
});

describe("the sheet was swiped away", () => {
  /** Press, swipe the sheet away, then the answer lands. */
  async function late(
    to: typeof byWhatsApp | typeof byText | typeof byEmail,
    answer: ReturnType<typeof ok>,
    given: Given = {},
  ) {
    const waiting = later();
    const sheet = await setUp({ createInvite: [waiting.promise] }, given);
    fill(sheet.flow, to.channel);
    const pressed = sheet.flow.press();
    sheet.flow.leave();
    waiting.answer(answer);
    await pressed;
    return sheet;
  }

  it.each([byWhatsApp, byText, byEmail])(
    "Given the sheet was swiped away before the answer, then nothing opens and the team is read again ($channel)",
    async (to) => {
      const { opened, share, alert, close, kept, readAgain } = await late(to, made(1, to));

      expect(await readAgain()).toBe(1);
      expect(opened()).toEqual([]);
      expect(share).not.toHaveBeenCalled();
      expect(alert).not.toHaveBeenCalled();
      // A second close would take away the page under the sheet.
      expect(close).not.toHaveBeenCalled();
      expect(kept()).not.toContain("#t=");
    },
  );

  it.each([
    ["already_member", fail("already_member", 409)],
    ["no answer", noAnswer()],
    ["the email did not go out", made(1, byEmail, { emailSent: false })],
  ])(
    "Given it failed or the email did not go out, then an alert says so and names nobody (%s)",
    async (_name, answer) => {
      const { alert } = await late(byEmail, answer);

      const words = alert.mock.calls.flat().join(" ");
      expect(alert).toHaveBeenCalledTimes(1);
      expect(words).not.toBe("");
      expect(words).not.toMatch(PERSONAL);
    },
  );

  it("Given a resend whose invite was used meanwhile, then the alert does not name who joined", async () => {
    const waiting = later();
    const { flow, alert } = await setUp(
      { resendInvite: [waiting.promise] },
      { invite: tomInvite() },
    );
    const pressed = flow.press();

    flow.leave();
    waiting.answer(fail("invite_used", 409));
    await pressed;

    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls.flat().join(" ")).not.toMatch(PERSONAL);
  });

  it("Given the session or the access ended, then a late answer shows no alert", async () => {
    let isAllowed = true;
    const mayManage = () => isAllowed;
    const waiting = later();
    const ended = await setUp({ createInvite: [waiting.promise] }, { mayManage });
    fill(ended.flow, "email");
    const pressed = ended.flow.press();
    ended.flow.leave();
    isAllowed = false;
    waiting.answer(noAnswer());
    await pressed;

    const refused = await late(byEmail, fail("permission_denied", 403));

    expect(ended.alert).not.toHaveBeenCalled();
    expect(refused.alert).not.toHaveBeenCalled();
  });

  it("Given the sheet closes and opens again with the same flow, then it works as before", async () => {
    const { flow, opened, alert } = await setUp({ createInvite: [made(1, byText)] });

    flow.leave();
    flow.open();
    fill(flow, "text");
    await flow.press();

    expect(flow.view().step).toBe("ready");
    expect(opened()).toHaveLength(1);
    expect(alert).not.toHaveBeenCalled();
  });
});

describe("ready", () => {
  it('Given an invite by WhatsApp, then it reads "Invite ready", "Did the message to Luis go out?", "Waiting to join · works until Dec 29" in the business time zone, and never "Sent"', async () => {
    const { flow, drawn } = await ready(byWhatsApp);

    const view = flow.view();

    expect(view).toMatchObject({
      step: "ready",
      title: "Invite ready",
      line: expect.stringContaining("Did the message to Luis go out?"),
      head: { label: "Done" },
      person: { name: "Luis Perez", line: "Waiting to join · works until Dec 29" },
      main: { label: "Invite another tech" },
    });
    expect([view.name, view.contact, view.share, view.message]).toEqual([null, null, null, null]);
    expect(drawn()).not.toMatch(/\bsent\b/i);
  });

  it("Given it, then Open WhatsApp again, Send as a text and Copy link or use another app carry the same link, and nothing more is asked from the API", async () => {
    const { flow, opened, share, routes } = await ready(byWhatsApp);
    const labels = wayLabels(flow);

    await flow.way("whatsapp");
    await flow.way("text");
    await flow.way("share");

    const text = `${MESSAGE} ${linkOf(1)}`;
    expect(labels).toEqual([
      "Open WhatsApp again",
      "Send as a text",
      "Send by email",
      "Copy link or use another app",
    ]);
    expect(readWhatsApp(opened()[1])).toEqual({ to: "https://wa.me/15125550163", text });
    expect(readSms(opened()[2])).toEqual({ to: `sms:${LUIS_PHONE}`, text });
    expect(share.mock.calls).toEqual([[expect.objectContaining({ message: text })]]);
    expect(routes()).toEqual(["createInvite"]);
    expect(flow.view().step).toBe("ready");
  });

  it("Given the share sheet can't open, then a line says so and the other ways stay", async () => {
    const { flow } = await ready(byText, [], {
      share: () => Promise.reject(new Error("no sheet")),
    });

    await flow.way("share");

    expect(flow.view()).toMatchObject({
      step: "ready",
      failed: expect.stringMatching(/didn't open/),
    });
    expect(areOff(flow)).toEqual([false, false, false, false]);
  });

  it("Given Send by email is pressed, then it asks for an email and says the old link stops, with a way back; when sent, then the invite is resent with channel `email` and the new link takes the old one's place", async () => {
    const { flow, sent, share, opened, kept, readAgain } = await ready(byWhatsApp, [
      made(2, byEmail),
    ]);

    await flow.way("email");
    const asks = flow.view();
    await flow.headPress();
    const back = flow.view().step;
    await flow.way("email");
    flow.setContact(LUIS_EMAIL);
    await flow.press();
    await flow.way("share");

    expect(asks).toMatchObject({
      step: "again",
      title: "Luis Perez",
      head: { label: "Back" },
      sendBy: { value: "email" },
      contact: { kind: "email", value: "" },
      main: { label: "Send a new link" },
      note: "The old link stops working.",
      name: null,
      share: null,
      cancel: null,
    });
    expect(back).toBe("ready");
    expect(sent.slice(1)).toEqual([
      {
        route: "resendInvite",
        input: { params: { inviteId: madeId(1) }, body: { businessId: BUSINESS, ...byEmail } },
      },
    ]);
    expect(flow.view().step).toBe("ready");
    expect(opened()).toHaveLength(1);
    expect(share.mock.calls[0]?.[0].message).toBe(`${MESSAGE} ${linkOf(2)}`);
    expect(kept()).not.toContain(linkOf(1));
    expect(await readAgain()).toBe(2);
  });

  it("Given an invite by email, when Send the email again is pressed, then it is resent to the same email; when Send as a text is pressed, then it asks for a phone first", async () => {
    const { flow, bodies, opened } = await ready(byEmail, [made(2, byEmail), made(3, byText)]);
    const labels = wayLabels(flow);

    await flow.way("email");
    const again = bodies("resendInvite");
    await flow.way("text");
    const asks = flow.view();
    const sentByPress = bodies("resendInvite").length;
    flow.setContact(TYPED_PHONE);
    await flow.press();

    expect(labels).toEqual([
      "Send the email again",
      "Send as a text",
      "Send on WhatsApp",
      "Copy link or use another app",
    ]);
    expect(again).toEqual([{ businessId: BUSINESS, ...byEmail }]);
    expect(asks).toMatchObject({ step: "again", contact: { kind: "phone", value: "" } });
    expect(sentByPress).toBe(1);
    expect(bodies("resendInvite")[1]).toEqual({ businessId: BUSINESS, ...byText });
    expect(opened().map((url) => readSms(url).text)).toEqual([`${MESSAGE} ${linkOf(3)}`]);
  });

  it("Given `emailSent` is false, then it says the email did not go out and offers the other ways", async () => {
    const { flow } = await setUp({ createInvite: [made(1, byEmail, { emailSent: false })] });
    fill(flow, "email");

    await flow.press();

    expect(flow.view().step).toBe("ready");
    expect(JSON.stringify(flow.view())).toMatch(/email didn't go out/i);
    expect(JSON.stringify(flow.view())).not.toMatch(/we sent/i);
    expect(areOff(flow)).toEqual([false, false, false, false]);
  });

  it("Given two resends in a row, then the second one uses the id of the first one's answer", async () => {
    const { flow, sent } = await ready(byEmail, [made(2, byEmail), made(3, byEmail)]);

    await flow.way("email");
    await flow.way("email");

    expect(sent.slice(1).map(({ input }) => input.params)).toEqual([
      { inviteId: madeId(1) },
      { inviteId: madeId(2) },
    ]);
  });

  it.each([
    [
      "no clear answer",
      noAnswer(),
      "We got no answer, so the old link may not work. Check the waiting list in Team and send it again there.",
    ],
    ["`invite_used`", fail("invite_used", 409), "Luis already joined."],
    ["a 404", fail("not_found", 404), "This invite is no longer there."],
  ])(
    "Given a resend gets no clear answer, `invite_used` or a 404, then the old link and id are gone, nothing can be sent with them, the team is read again and a line says what to do (%s)",
    async (_name, answer, line) => {
      const { flow, routes, opened, share, kept, readAgain } = await ready(byEmail, [answer]);

      await flow.way("email");
      const ended = flow.view();
      await flow.press();
      for (const way of ["email", "text", "whatsapp", "share"] as const) await flow.way(way);

      expect(ended).toMatchObject({ step: "ended", head: { label: "Done" }, main: null, ways: [] });
      expect(ended.failed).toBe(line);
      expect(kept()).not.toContain(linkOf(1));
      expect(kept()).not.toContain(madeId(1));
      expect(routes()).toEqual(["createInvite", "resendInvite"]);
      expect([opened(), share.mock.calls]).toEqual([[], []]);
      // Once for the new invite, once for the resend.
      expect(await readAgain()).toBe(2);
    },
  );

  it("Given a resend is refused before anything changed (`rate_limited`), then the old link still works from the ready step, with the reason", async () => {
    const limited = fail("rate_limited", 429);
    const fromReady = await ready(byEmail, [limited]);
    const fromField = await ready(byWhatsApp, [limited]);

    await fromReady.flow.way("email");
    await fromField.flow.way("email");
    fromField.flow.setContact(LUIS_EMAIL);
    await fromField.flow.press();
    const refused = fromField.flow.view();
    await fromField.flow.headPress();
    for (const { flow } of [fromReady, fromField]) await flow.way("share");

    expect(refused).toMatchObject({ step: "again", contact: { value: LUIS_EMAIL } });
    expect(refused.failed).toMatch(/^Too many invite emails today\./);
    for (const { flow, share } of [fromReady, fromField]) {
      expect(flow.view().step).toBe("ready");
      expect(share.mock.calls.map(([content]) => content.message)).toEqual([
        `${MESSAGE} ${linkOf(1)}`,
      ]);
    }
  });

  it("Given Send the email again is refused (`rate_limited`), then the ready step shows the reason", async () => {
    const { flow } = await ready(byEmail, [fail("rate_limited", 429)]);

    await flow.way("email");

    expect(flow.view()).toMatchObject({
      step: "ready",
      failed: expect.stringMatching(/^Too many invite emails today\./),
    });
    expect(areOff(flow)).toEqual([false, false, false, false]);
  });

  it("Given a resend is on its way, then every way is off, and on again with the new link", async () => {
    const waiting = later();
    const { flow, routes, share } = await ready(byEmail, [waiting.promise]);

    const resent = flow.way("email");
    const during = areOff(flow);
    await flow.way("share");
    await flow.way("text");
    const pressedDuring = { shared: share.mock.calls.length, step: flow.view().step };
    waiting.answer(made(2, byEmail));
    await resent;
    await flow.way("share");

    expect(during).toEqual([true, true, true, true]);
    expect(pressedDuring).toEqual({ shared: 0, step: "ready" });
    expect(routes()).toEqual(["createInvite", "resendInvite"]);
    expect(areOff(flow)).toEqual([false, false, false, false]);
    expect(share.mock.calls.map(([content]) => content.message)).toEqual([
      `${MESSAGE} ${linkOf(2)}`,
    ]);
  });

  it("Given Invite another tech, then an empty form shows; given Done, then the sheet closes and the link is nowhere in a cache, route or storage", async () => {
    const another = await ready(byWhatsApp);
    const done = await ready(byWhatsApp);
    const whileReady = done.drawn();

    await another.flow.press();
    await done.flow.headPress();
    done.flow.leave();

    expect(another.flow.view()).toMatchObject({
      step: "form",
      name: { value: "" },
      sendBy: { value: "text" },
      contact: { value: "" },
      share: { follow: { picked: true } },
      failed: null,
    });
    expect(another.close).not.toHaveBeenCalled();
    expect(done.close).toHaveBeenCalledTimes(1);
    // The link is never drawn, also not while it is ready. Routes and storage: screens.test.ts.
    expect(whileReady).not.toContain("#t=");
    for (const { kept } of [another, done]) expect(kept()).not.toMatch(/#t=|link1/);
  });
});

describe("a waiting invite", () => {
  it('Given Tom\'s expired invite, then it reads "Invited by email on Dec 14. The link expired on Dec 21." with his email filled in; a live one reads "The link works until ..."', async () => {
    const tom = await setUp({}, { invite: tomInvite() });
    const luis = await setUp({}, { invite: luisInvite() });

    expect(tom.flow.view()).toMatchObject({
      step: "again",
      title: "Tom Nguyen",
      line: "Invited by email on Dec 14. The link expired on Dec 21.",
      head: { label: "Close" },
      sendBy: { value: "email" },
      contact: { kind: "email", value: TOM_EMAIL },
      main: { label: "Send a new link" },
      note: "The old link stops working.",
      cancel: { label: "Cancel invite", disabled: false, dialog: null },
    });
    expect(luis.flow.view().line).toBe(
      "Invited by WhatsApp on Dec 22. The link works until Dec 29.",
    );
    expect(digits(luis.flow.view().contact?.value)).toMatch(/^1?5125550163$/);
    expect([...tom.sent, ...luis.sent]).toEqual([]);
  });

  it("Given a waiting invite to a phone of another country, then the field has its code and number", async () => {
    const { flow } = await setUp({}, { invite: luisInvite({ phone: "+972501234567" }) });

    const { code, number } = splitPhone(flow.view().contact?.value ?? "");
    expect([code, digits(number)]).toEqual(["972", "501234567"]);
  });

  it("Given Send a new link, then the invite is resent with the picked channel and the contact in the field, and the ready step shows", async () => {
    const { flow, sent, opened, readAgain } = await setUp(
      { resendInvite: [made(1, byWhatsApp, { name: "Tom Nguyen" })] },
      { invite: tomInvite() },
    );
    flow.pickChannel("whatsapp");
    flow.setContact(TYPED_PHONE);

    await flow.press();

    expect(sent).toEqual([
      {
        route: "resendInvite",
        input: { params: { inviteId: TOM_INVITE }, body: { businessId: BUSINESS, ...byWhatsApp } },
      },
    ]);
    expect(opened().map((url) => readWhatsApp(url).text)).toEqual([`${MESSAGE} ${linkOf(1)}`]);
    expect(flow.view()).toMatchObject({
      step: "ready",
      person: { name: "Tom Nguyen" },
      cancel: null,
    });
    expect(await readAgain()).toBe(1);
  });

  it("Given a resend from the waiting invite gets no clear answer, then it can't be sent or canceled with the old id", async () => {
    const { flow, routes } = await setUp({ resendInvite: [noAnswer()] }, { invite: tomInvite() });

    await flow.press();
    const ended = flow.view();
    await flow.press();
    flow.askCancel();
    await flow.confirmCancel();

    expect(ended).toMatchObject({ step: "ended", title: "Tom Nguyen", main: null, cancel: null });
    expect(routes()).toEqual(["resendInvite"]);
  });

  it("Given Cancel invite, when it is confirmed, then `cancelInvite` is sent once, the sheet closes and the team is read again; Keep invite sends nothing", async () => {
    const waiting = later();
    const { flow, sent, close, readAgain } = await setUp(
      { cancelInvite: [waiting.promise] },
      { invite: tomInvite() },
    );

    flow.askCancel();
    const asks = flow.view().cancel?.dialog;
    flow.keepInvite();
    const kept = { dialog: flow.view().cancel?.dialog, sent: sent.length };
    flow.askCancel();
    const presses = [flow.confirmCancel(), flow.confirmCancel(), flow.press()];
    const isLoading = flow.view().cancel?.dialog?.loading;
    waiting.answer(ok(undefined));
    await Promise.all(presses);

    expect(asks).toMatchObject({
      title: "Cancel Tom's invite?",
      keep: "Keep invite",
      cancel: "Cancel invite",
      failed: null,
      loading: false,
    });
    expect(kept).toEqual({ dialog: null, sent: 0 });
    expect(isLoading).toBe(true);
    expect(sent).toEqual([
      {
        route: "cancelInvite",
        input: { params: { inviteId: TOM_INVITE }, body: { businessId: BUSINESS } },
      },
    ]);
    expect(close).toHaveBeenCalledTimes(1);
    expect(await readAgain()).toBe(1);
  });

  it.each([
    [noAnswer(), "Check your connection and try again.", 0],
    [fail("invite_used", 409), "Tom already joined.", 1],
    [fail("not_found", 404), "This invite is no longer there.", 1],
  ])(
    "Given a cancel fails, then the dialog stays and says why; given `invite_used` or a 404, then the team is also read again (%#)",
    async (answer, line, reads) => {
      const { flow, close, readAgain } = await setUp(
        { cancelInvite: [answer] },
        { invite: tomInvite() },
      );
      flow.askCancel();

      await flow.confirmCancel();

      expect(flow.view().cancel?.dialog).toMatchObject({ failed: line, loading: false });
      expect(close).not.toHaveBeenCalled();
      expect(await readAgain()).toBe(reads);
    },
  );
});

describe("a waiting invite that is not waiting anymore", () => {
  it("Given a cancel found that Tom already joined, when the dialog is closed, then the sheet says so and the old id is not used again", async () => {
    const { flow, routes } = await setUp(
      { cancelInvite: [fail("invite_used", 409)] },
      { invite: tomInvite() },
    );
    flow.askCancel();
    await flow.confirmCancel();
    const keep = flow.view().cancel?.dialog?.keep;

    await flow.confirmCancel();
    flow.keepInvite();
    await flow.press();

    expect(keep).toBe("Close");
    expect(flow.view()).toMatchObject({
      step: "ended",
      failed: "Tom already joined.",
      main: null,
      cancel: null,
    });
    expect(routes()).toEqual(["cancelInvite"]);
  });

  it("Given the sheet was swiped away during a cancel, then it closes nothing, and only a failure shows an alert, naming nobody", async () => {
    const late = async (answer: ReturnType<typeof ok>) => {
      const waiting = later();
      const sheet = await setUp({ cancelInvite: [waiting.promise] }, { invite: tomInvite() });
      sheet.flow.askCancel();
      const pressed = sheet.flow.confirmCancel();
      sheet.flow.leave();
      waiting.answer(answer);
      await pressed;
      return sheet;
    };

    const canceled = await late(ok(undefined));
    const used = await late(fail("invite_used", 409));

    expect(canceled.close).not.toHaveBeenCalled();
    expect(canceled.alert).not.toHaveBeenCalled();
    expect(await canceled.readAgain()).toBe(1);
    expect(used.close).not.toHaveBeenCalled();
    expect(used.alert).toHaveBeenCalledTimes(1);
    expect(used.alert.mock.calls.flat().join(" ")).not.toMatch(PERSONAL);
  });

  it("Given a cancel worked, when the buttons are pressed while the sheet closes, then nothing is sent with the dead id", async () => {
    const { flow, routes, close } = await setUp(
      { cancelInvite: [ok(undefined)] },
      { invite: tomInvite() },
    );
    flow.askCancel();
    await flow.confirmCancel();
    const after = flow.view();

    await flow.confirmCancel();
    flow.askCancel();
    await flow.confirmCancel();
    await flow.press();

    expect(after).toMatchObject({ step: "ended", main: null, cancel: null, failed: null });
    expect(flow.state()).toMatchObject({ waiting: null, dialog: null });
    expect(routes()).toEqual(["cancelInvite"]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("Given Close is pressed twice, then the sheet closes once, so Team stays", async () => {
    const { flow, close } = await setUp({}, { invite: tomInvite() });

    flow.headPress();
    flow.headPress();

    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe("permissions", () => {
  it("Given a person with no `team.manage` in the business of the address, when the invite sheet opens, then nothing is asked and it says the owner manages the team", async () => {
    const { flow, sent, drawn } = await setUp(
      { createInvite: [made(1, byText)] },
      { mayManage: () => false },
    );
    const opened = flow.view();

    fill(flow, "text");
    await flow.press();

    expect(opened).toMatchObject({ step: "refused", name: null, contact: null, main: null });
    expect(drawn()).toContain(OWNER_MANAGES);
    expect(sent).toEqual([]);
  });

  it("Given the owner of A who is a tech in B, then every create, resend and cancel is only asked for A", async () => {
    const { flow, bodies } = await ready(byEmail, [made(2, byEmail)]);
    const waiting = await setUp({ cancelInvite: [ok(undefined)] }, { invite: tomInvite() });

    await flow.way("email");
    waiting.flow.askCancel();
    await waiting.flow.confirmCancel();

    const asked = [
      ...bodies("createInvite"),
      ...bodies("resendInvite"),
      ...waiting.bodies("cancelInvite"),
    ];
    expect(asked.map((body) => body?.businessId)).toEqual([BUSINESS, BUSINESS, BUSINESS]);
  });

  it("Given a typed form, when a read says the access is gone, then the name and contact go, nothing can be sent and Team is read again", async () => {
    const { flow, sent, kept, readAgain } = await setUp({ createInvite: [made(1, byText)] });
    fill(flow, "text");

    flow.refuse();
    await flow.press();

    expect(flow.view()).toMatchObject({ step: "refused", name: null, contact: null, main: null });
    expect(kept()).not.toMatch(PERSONAL);
    expect(sent).toEqual([]);
    expect(await readAgain()).toBe(1);
  });

  it.each([
    ["made", made(1, byText)],
    ["an email that failed", made(1, byEmail, { emailSent: false })],
    ["no answer", noAnswer()],
  ])(
    "Given a create is on its way, when a read says the access is gone, then its answer shows no link, opens nothing and gives no alert (%s)",
    async (_, answer) => {
      const waiting = later();
      const { flow, kept, opened, alert } = await setUp({ createInvite: [waiting.promise] });
      fill(flow, "text");
      const pressed = flow.press();

      flow.refuse();
      waiting.answer(answer);
      await pressed;

      expect(flow.view().step).toBe("refused");
      expect(kept()).not.toMatch(PERSONAL);
      expect(opened()).toEqual([]);
      expect(alert).not.toHaveBeenCalled();
    },
  );

  const REFUSED = ["forbidden", "permission_denied", "no_business"];
  it.each([
    ...REFUSED.flatMap((code) =>
      (["create", "resend", "cancel"] as const).map((what) => [what, code] as const),
    ),
    ["create", "not_found"] as const,
  ])(
    "Given a create, resend or cancel is refused (403, `no_business`), or a create answers 404, then no name, phone, email or link stays on screen (%s, %s)",
    async (what, code) => {
      const answer = fail(code, code === "not_found" ? 404 : 403);
      const sheet =
        what === "create"
          ? await setUp({ createInvite: [answer] })
          : what === "resend"
            ? await ready(byEmail, [answer])
            : await setUp({ cancelInvite: [answer] }, { invite: tomInvite() });

      if (what === "create") {
        fill(sheet.flow, "whatsapp");
        await sheet.flow.press();
      } else if (what === "resend") {
        await sheet.flow.way("email");
      } else {
        sheet.flow.askCancel();
        await sheet.flow.confirmCancel();
      }

      expect(sheet.flow.view()).toMatchObject({
        step: "refused",
        main: null,
        ways: [],
        cancel: null,
      });
      expect(sheet.drawn()).toContain(OWNER_MANAGES);
      expect(sheet.kept()).not.toMatch(PERSONAL);
    },
  );
});
