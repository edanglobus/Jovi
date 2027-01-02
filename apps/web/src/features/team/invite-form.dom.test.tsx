// Spec: agent-os/specs/2026-12-23-0045-web-invite-form-panel (B479): Form, Sending, Ready, Permissions.
// The whole Team page in the shell; the API is a fake that refuses as the real one does
// (test/people-api.fake.ts, test/invites.fake.ts). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
// Design: design/v4/invite-tech/web-invite.png, web-invite-ready.png.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { browser, readText, readWhatsApp } from "../../../test/browser-ways.fake";
import {
  BUTTONS,
  choice,
  copyLink,
  field,
  fillLuis,
  hrefOf,
  inPanel,
  inviteLuis,
  LUIS_EMAIL,
  LUIS_TYPED,
  linkIsNowhere,
  maybeField,
  messageBox,
  note,
  openForm,
  openWaiting,
  pageHolds,
  panel,
  panelTitle,
  panelWords,
  pickedWay,
  pickShare,
  pickWay,
  pressMain,
  readyWay,
  setUp,
  tearDown,
  typeIn,
  type Way,
  waitingRow,
  wayNames,
} from "../../../test/invite-panel.fake";
import {
  inviteWorld,
  LUIS_PHONE,
  TOKEN_MARK,
  TOM_EMAIL,
  tomsInvite,
} from "../../../test/invites.fake";
import { A, api, auth, B, host, named, sentTo, shown } from "../../../test/jobs-page.fake";
import {
  calm,
  confirm,
  EVERY,
  hold,
  openPage,
  press,
  pressEscape,
  pressRow,
  setBusinesses,
  share,
  without,
  world,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeEach(setUp);
afterEach(tearDown);

const bodies = (route: string) => sentTo(route).map(({ input }) => input.body);
const lastLink = () => inviteWorld.rows.at(-1)?.link;
const MESSAGE = "Bright Home Services invited you to join the team on Servlex:";

describe("the invite form", () => {
  it("Given Invite a tech is pressed, then the side panel shows Name, Send it by (Text, WhatsApp, Email; Text picked), Mobile phone and What they keep, with the focus in Name", async () => {
    await openForm();

    expect(panelTitle()).toBe("Invite a tech");
    expect(panelWords()).toContain("Send it by");
    expect(wayNames()).toEqual(["Text", "WhatsApp", "Email"]);
    expect(pickedWay()).toBe("Text");
    expect(field("Mobile phone").value).toBe("");
    expect(maybeField("Email")).toBeUndefined();
    expect(panelWords()).toContain("What they keep");
    expect(choice("The same as the other techs").picked).toBe(true);
    expect(choice("Another share").picked).toBe(false);
    expect(panelWords()).toContain("The link works once, for 7 days");
    expect(document.activeElement).toBe(field("Name"));
  });

  // Spec: agent-os/specs/2027-01-02-1030-built-like-the-pictures (B1041, picture 16)
  it("Given the form, then Name and the phone are rows of one card, and the share says the real number first", async () => {
    await openForm();

    const card = field("Name").closest(".rounded-sheet");
    expect(card?.contains(field("Mobile phone"))).toBe(true);
    expect(field("Name").placeholder).toBe("First and last name");
    expect(choice("The same as the other techs").words).toMatch(
      /^35% of each job, after parts\s*The same as the other techs$/,
    );
    expect(choice("Another share").words).toMatch(/^Another share\s*Only for this tech$/);
  });

  it('Given Email is picked, then the field asks for an email and the button is "Send email invite"; Text and WhatsApp ask for a phone, with "Open Messages" and "Open WhatsApp"', async () => {
    await openForm();
    const seen = [];

    for (const way of ["Email", "Text", "WhatsApp"]) {
      await pickWay(way);
      seen.push({
        way: pickedWay(),
        email: maybeField("Email") !== undefined,
        phone: maybeField("Mobile phone") !== undefined,
        buttons: Object.values(BUTTONS).filter((name) => inPanel(name)),
      });
    }

    expect(seen).toEqual([
      { way: "Email", email: true, phone: false, buttons: ["Send email invite"] },
      { way: "Text", email: false, phone: true, buttons: ["Open Messages"] },
      { way: "WhatsApp", email: false, phone: true, buttons: ["Open WhatsApp"] },
    ]);
  });

  it("Given a phone was typed, when Email and then Text is picked, then the phone is still there", async () => {
    await openForm();
    await typeIn("Mobile phone", LUIS_TYPED);

    await pickWay("Email");
    const email = field("Email").value;
    await typeIn("Email", LUIS_EMAIL);
    await pickWay("Text");
    const phone = field("Mobile phone").value;
    await pickWay("Email");

    expect(email).toBe("");
    expect(phone).toBe(LUIS_TYPED);
    expect(field("Email").value).toBe(LUIS_EMAIL);
  });

  it.each([
    ["Text", "Mobile phone", "555-01"],
    ["WhatsApp", "Mobile phone", "555-01"],
    ["Email", "Email", "luis@"],
  ] as [Way, string, string][])(
    "Given an empty name and a bad phone or email, when the button is pressed, then each field says so, the first one has the focus, nothing is sent and no tab opens (%s)",
    async (way, contact, typo) => {
      await openForm();
      await pickWay(way);
      await typeIn("Name", "  ");
      await typeIn(contact, typo);

      await pressMain(BUTTONS[way]);
      const both = [note("Name"), note(contact)];
      const first = document.activeElement === field("Name");
      await typeIn("Name", "Luis Perez");
      await pressMain(BUTTONS[way]);

      expect(both.every((line) => line !== "")).toBe(true);
      expect(first).toBe(true);
      expect(field(contact).getAttribute("aria-invalid")).toBe("true");
      expect(document.activeElement).toBe(field(contact));
      expect(sentTo("createInvite")).toEqual([]);
      expect(browser.tabs).toEqual([]);
      expect(browser.texts).toEqual([]);
    },
  );

  it('Given a 40% default, then the default share reads "40% of each job, after parts"; given it can\'t be read, then there is no number', async () => {
    inviteWorld.split = 40;
    await openForm();
    const read = choice("The same as the other techs").words;
    world.fails.getBusinessSplit = "internal";

    await openForm();

    expect(read).toContain("40% of each job, after parts");
    expect(choice("The same as the other techs").words).not.toMatch(/\d/);
  });

  it("Given the default share, when sent, then no `techPercent` is sent", async () => {
    inviteWorld.split = 40;
    await inviteLuis("Text");

    const [first, ...others] = bodies("createInvite");
    expect(first).toBeDefined();
    expect(first).not.toHaveProperty("techPercent");
    expect(others).toEqual([]);
  });

  // One test each: four whole invites in one ran out of time on a slow machine.
  it.each([0, 41, 100])(
    'Given "Another share" at %i, when sent, then that number is',
    async (percent) => {
      inviteWorld.split = 40;
      await openForm();
      await fillLuis("Text");
      await pickShare("Another share", 40, percent);
      await pressMain(BUTTONS.Text);

      expect(bodies("createInvite").map((body) => body?.techPercent)).toEqual([percent]);
    },
  );

  it("Given a tech is open under the form, when a share is picked in the form, then the tech's picked share does not change", async () => {
    await openPage("/team");
    await pressRow("Dani Reyes");
    await press(named(host, "Invite a tech"));

    await choice("Another share").press();
    const own = choice("Another share");
    const withOwn = [share("Business default").picked, share("Only for Dani").picked];
    await choice("The same as the other techs").press();

    expect(own.picked).toBe(true);
    expect(own.group).not.toBe("share");
    expect(choice("The same as the other techs").picked).toBe(true);
    expect(withOwn).toEqual([false, true]);
    expect([share("Business default").picked, share("Only for Dani").picked]).toEqual([
      false,
      true,
    ]);
  });

  it('Given the business is Bright Home Services, then the message box reads "Bright Home Services invited you to join the team on Servlex:" and names no person and no percent', async () => {
    await openForm();
    await fillLuis("WhatsApp");

    expect(messageBox()).toContain(`${MESSAGE} ${window.location.origin}/join`);
    expect(messageBox()).not.toMatch(/%|percent|Avi|Cohen|Luis|Perez/);
  });

  it('Given the business name can\'t be read, then the message reads "Join our team on Servlex:"', async () => {
    world.fails.listMyBusinesses = "internal";
    await openForm();
    const box = messageBox();
    await fillLuis("Text");

    await pressMain(BUTTONS.Text);

    expect(box).toContain("Join our team on Servlex:");
    expect(readText(browser.texts[0]).body).toBe(`Join our team on Servlex: ${lastLink()}`);
  });
});

describe("sending an invite", () => {
  it("Given WhatsApp, when the button is pressed, then the invite is made with channel `whatsapp`, and `wa.me` opens with the full number in digits and the message with the link", async () => {
    await inviteLuis("WhatsApp");

    expect(bodies("createInvite")).toEqual([
      { businessId: A, channel: "whatsapp", phone: LUIS_PHONE, name: "Luis Perez" },
    ]);
    expect(browser.tabs).toHaveLength(1);
    expect(readWhatsApp(browser.tabs[0]?.url)).toEqual({
      host: "https://wa.me",
      to: "15125550163",
      body: `${MESSAGE} ${lastLink()}`,
    });
    expect(browser.texts).toEqual([]);
  });

  // agent-os/specs/2026-12-26-1615-phone-any-country
  it("Given Israel is picked and a phone as written there, then the invite is made with the whole number and `wa.me` opens with it", async () => {
    await openForm();
    await fillLuis("WhatsApp");
    const country = document.querySelector<HTMLSelectElement>('select[aria-label="Country code"]');
    await act(async () => {
      if (country) country.value = "Israel";
      country?.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await typeIn("Mobile phone", "050-123-4567");
    await pressMain(BUTTONS.WhatsApp);

    expect(bodies("createInvite")).toMatchObject([{ phone: "+972501234567" }]);
    expect(readWhatsApp(browser.tabs[0]?.url).to).toBe("972501234567");
  });

  it("Given Text, when the button is pressed, then the invite is made with channel `text`, and an `sms:` link opens with the number and the message with the link", async () => {
    await inviteLuis("Text");

    expect(bodies("createInvite")).toEqual([
      { businessId: A, channel: "text", phone: LUIS_PHONE, name: "Luis Perez" },
    ]);
    expect(browser.texts.map(readText)).toEqual([
      { to: LUIS_PHONE, body: `${MESSAGE} ${lastLink()}` },
    ]);
    expect(browser.tabs).toEqual([]);
  });

  it("Given Email, when the button is pressed, then the invite is made with channel `email` and no phone, and nothing opens", async () => {
    await openForm();
    await typeIn("Mobile phone", LUIS_TYPED);
    await fillLuis("Email");

    await pressMain(BUTTONS.Email);

    expect(bodies("createInvite")).toEqual([
      { businessId: A, channel: "email", email: LUIS_EMAIL, name: "Luis Perez" },
    ]);
    expect(panelWords()).toContain(`We sent the email to ${LUIS_EMAIL}.`);
    expect(browser.tabs).toEqual([]);
    expect(browser.texts).toEqual([]);
  });

  it("Given WhatsApp, then its tab opens in the press, has no `opener`, and closes when the invite fails", async () => {
    await openForm();
    await fillLuis("WhatsApp");
    const release = hold("createInvite");

    await pressMain(BUTTONS.WhatsApp);
    const inThePress = browser.tabs.map(({ url, opener, closed }) => ({ url, opener, closed }));
    await act(async () => release());
    await calm();
    const sent = { ...browser.tabs[0] };
    await openForm();
    await fillLuis("WhatsApp");
    world.fails.createInvite = "service_unavailable";
    await pressMain(BUTTONS.WhatsApp);

    expect(inThePress).toEqual([{ url: "", opener: null, closed: false }]);
    expect(sent.url).toMatch(/^https:\/\/wa\.me\//);
    expect(sent.openerThen).toBeNull();
    expect(sent.closed).toBe(false);
    expect(browser.tabs[1]).toMatchObject({ url: "", closed: true });
  });

  it("Given the browser blocks the tab, then the ready state still offers copy link and the other ways", async () => {
    browser.blocksTabs = true;

    await inviteLuis("WhatsApp");

    expect(panelTitle()).toBe("Invite ready");
    expect(readWhatsApp(hrefOf("Open WhatsApp again")).to).toBe("15125550163");
    expect(readText(hrefOf("Send as a text")).to).toBe(LUIS_PHONE);
    expect(readyWay("Send by email")).toBeDefined();
    expect(await copyLink()).toBe(lastLink());
  });

  it("Given the button is pressed twice, then one invite is made", async () => {
    await openForm();
    await fillLuis("WhatsApp");
    const release = hold("createInvite");
    const main = inPanel(BUTTONS.WhatsApp);

    act(() => {
      main?.click();
      main?.click();
    });
    await calm();
    act(() => main?.click());
    await act(async () => release());
    await calm();

    expect(sentTo("createInvite")).toHaveLength(1);
    expect(browser.tabs).toHaveLength(1);
    expect(panelTitle()).toBe("Invite ready");
  });

  it.each([
    ["already_member", "This person is already on your team."],
    ["rate_limited", "Too many invite emails today. Send it by text or WhatsApp, or try tomorrow."],
    ["validation_failed", "Check the name and the phone or email."],
    ["service_unavailable", "Check your connection and try again."],
  ])(
    "Given `already_member`, `rate_limited`, `validation_failed` or no answer, then its own line shows, every typed value stays and the button works again (%s)",
    async (code, line) => {
      await openForm();
      await typeIn("Mobile phone", LUIS_TYPED);
      await fillLuis("Email");
      await pickShare("Another share", 35, 37);
      world.fails.createInvite = code;

      await pressMain(BUTTONS.Email);
      const refused = panelWords();
      const kept = [field("Name").value, field("Email").value, choice("Another share").picked];
      world.fails = {};
      await pressMain(BUTTONS.Email);

      expect(refused).toContain(line);
      expect(kept).toEqual(["Luis Perez", LUIS_EMAIL, true]);
      expect(bodies("createInvite").map((body) => body?.techPercent)).toEqual([37, 37]);
      expect(panelTitle()).toBe("Invite ready");
    },
  );

  it.each(["Text", "WhatsApp"] as Way[])(
    "Given the panel was closed before the answer, then nothing opens, no link shows, and the list is read again (%s)",
    async (way) => {
      await openForm();
      await fillLuis(way);
      const release = hold("createInvite");
      await pressMain(BUTTONS[way]);
      await press(inPanel("Close"));
      const readBefore = sentTo("listInvites").length;

      await act(async () => release());
      await calm();

      expect(inviteWorld.rows).toHaveLength(1);
      expect(panel()).toBeNull();
      expect(browser.texts).toEqual([]);
      expect(browser.tabs.every((tab) => tab.url === "" && tab.closed)).toBe(true);
      expect(linkIsNowhere()).toBe(true);
      expect(sentTo("listInvites").length).toBeGreaterThan(readBefore);
      expect(host.textContent).toContain("Luis Perez");
    },
  );
});

describe("an invite that is ready", () => {
  it('Given an invite by WhatsApp, then it reads "Invite ready", "Did the message to Luis go out?", "Waiting to join, works until Dec 29", and never "Sent"', async () => {
    await inviteLuis("WhatsApp");

    expect(panelTitle()).toBe("Invite ready");
    expect(panelWords()).toContain("Did the message to Luis go out?");
    expect(panelWords()).toContain("Luis Perez");
    expect(panelWords()).toContain("Waiting to join, works until Dec 29");
    expect(panelWords()).not.toMatch(/\bsent\b/i);
  });

  it("Given it, then Open WhatsApp again and Send as a text carry the same link, and nothing more is asked from the API", async () => {
    await inviteLuis("WhatsApp");
    const asked = api.sent.length;
    const body = `${MESSAGE} ${lastLink()}`;

    const again = readWhatsApp(hrefOf("Open WhatsApp again"));
    const text = readText(hrefOf("Send as a text"));
    await press(readyWay("Open WhatsApp again"));
    await press(readyWay("Send as a text"));

    expect(again).toEqual({ host: "https://wa.me", to: "15125550163", body });
    expect(text).toEqual({ to: LUIS_PHONE, body });
    expect(api.sent.slice(asked).filter(({ method }) => method !== "get")).toEqual([]);
    expect(panelTitle()).toBe("Invite ready");
  });

  it('Given Copy the link is pressed, then the link is copied and it reads "Copied"; given the browser refuses, then the link shows in a field to copy', async () => {
    await inviteLuis("Text");
    const inField = () =>
      [...(panel()?.querySelectorAll("input") ?? [])].find((one) => one.value === lastLink());

    const copied = await copyLink();
    const says = panelWords();
    const fieldBefore = inField();
    await inviteLuis("Text");
    browser.refusesCopy = true;
    await press(readyWay("Copy the link"));

    expect(copied).toMatch(new RegExp(`#t=${TOKEN_MARK}`));
    expect(says).toContain("Copied");
    expect(fieldBefore).toBeUndefined();
    expect(inField()?.readOnly).toBe(true);
    expect(panelWords()).not.toContain("Copied");
  });

  it("Given Send by email is pressed, then it asks for an email and says the old link stops; when sent, then the invite is resent with channel `email` and the new link takes the old one's place", async () => {
    await inviteLuis("WhatsApp");
    const [first] = inviteWorld.rows;

    await press(readyWay("Send by email"));
    const asks = { way: pickedWay(), email: field("Email").value, words: panelWords() };
    const sentBefore = sentTo("resendInvite").length;
    await typeIn("Email", LUIS_EMAIL);
    await pressMain("Send a new link");

    expect(asks).toMatchObject({ way: "Email", email: "" });
    expect(asks.words).toContain("The old link stops working.");
    expect(sentBefore).toBe(0);
    expect(sentTo("resendInvite").map(({ input }) => input)).toEqual([
      {
        params: { inviteId: first?.id },
        body: { businessId: A, channel: "email", email: LUIS_EMAIL },
      },
    ]);
    expect(panelTitle()).toBe("Invite ready");
    expect(await copyLink()).toBe(lastLink());
    expect(lastLink()).not.toBe(first?.link);
    expect(pageHolds(String(first?.link))).toBe(false);
  });

  it("Given an invite by email, when Send the email again is pressed, then it is resent to the same email; when Send as a text is pressed, then it asks for a phone first", async () => {
    await inviteLuis("Email");

    await press(readyWay("Send the email again"));
    const again = bodies("resendInvite");
    await press(readyWay("Send as a text"));
    const asks = { way: pickedWay(), phone: field("Mobile phone").value };
    const sentByPress = sentTo("resendInvite").length;
    await typeIn("Mobile phone", LUIS_TYPED);
    await pressMain("Send a new link");

    expect(again).toEqual([{ businessId: A, channel: "email", email: LUIS_EMAIL }]);
    expect(asks).toEqual({ way: "Text", phone: "" });
    expect(sentByPress).toBe(1);
    expect(bodies("resendInvite")[1]).toEqual({
      businessId: A,
      channel: "text",
      phone: LUIS_PHONE,
    });
    expect(browser.texts.map((href) => readText(href).body)).toEqual([`${MESSAGE} ${lastLink()}`]);
  });

  it("Given `emailSent` is false, then it says the email did not go out, never that it did, and offers the other ways", async () => {
    inviteWorld.emailFails = true;

    await inviteLuis("Email");

    expect(panelWords()).toMatch(/email (did not|didn['’]t) go out/i);
    expect(panelWords()).not.toMatch(/we sent/i);
    expect(readyWay("Send the email again")).toBeDefined();
    expect(readyWay("Send as a text")).toBeDefined();
    expect(readyWay(/WhatsApp/)).toBeDefined();
    expect(readyWay("Copy the link")).toBeDefined();
  });

  it("Given two resends in a row, then the second one uses the id of the first one's answer", async () => {
    await inviteLuis("Email");

    await press(readyWay("Send the email again"));
    await press(readyWay("Send the email again"));

    const [first, second, third] = inviteWorld.rows;
    expect(sentTo("resendInvite").map(({ input }) => input.params?.inviteId)).toEqual([
      first?.id,
      second?.id,
    ]);
    expect(third?.state).toBe("open");
    expect(await copyLink()).toBe(third?.link);
  });

  const ENDINGS: [string, string, () => void][] = [
    ["no answer", "Check the waiting list in Team", () => fail("service_unavailable")],
    ["a 500", "Check the waiting list in Team", () => fail("internal_error")],
    ["invite_used", "Luis already joined.", () => fail("invite_used")],
    ["not_found", "This invite is no longer there.", () => fail("not_found")],
  ];
  const fail = (code: string) => {
    world.fails.resendInvite = code;
  };
  it.each(ENDINGS)(
    "Given a resend gets no answer, `invite_used` or a 404, then the old link is gone from the page, nothing can be sent with the old id, the list is read again and a line says what to do (%s)",
    async (_case, line, refuse) => {
      await inviteLuis("Email");
      browser.refusesCopy = true;
      await press(readyWay("Copy the link"));
      const shownBefore = pageHolds(TOKEN_MARK);
      const readBefore = sentTo("listInvites").length;
      refuse();

      await press(readyWay("Send the email again"));

      expect(shownBefore).toBe(true);
      expect(panelTitle()).toBe("Luis Perez");
      expect(panelWords()).toContain(line);
      expect(linkIsNowhere()).toBe(true);
      expect(sentTo("listInvites").length).toBeGreaterThan(readBefore);
      const offered = ["Invite ready", "Send the email again", "Copy the link", "Send a new link"];
      expect(offered.filter((name) => readyWay(name))).toEqual([]);
      await pressMain("Done");
      expect(panel()).toBeNull();
      expect(waitingRow("Luis Perez")).toBeDefined();
    },
  );

  it("Given a resend from the waiting list gets no answer, then it can't be sent again with the old id and the list is read again", async () => {
    tomsInvite();
    await openPage("/team");
    await openWaiting("Tom Nguyen");
    const readBefore = sentTo("listInvites").length;
    fail("service_unavailable");

    await pressMain("Send a new link");

    expect(panelWords()).toContain("Check the waiting list in Team");
    expect(inPanel("Send a new link")).toBeUndefined();
    expect(inPanel("Cancel invite")).toBeUndefined();
    expect(sentTo("listInvites").length).toBeGreaterThan(readBefore);
  });

  it("Given a resend is refused before anything changed (`rate_limited`), then the old link still shows with the reason", async () => {
    await inviteLuis("Email");
    fail("rate_limited");

    await press(readyWay("Send the email again"));

    expect(panelTitle()).toBe("Invite ready");
    expect(panelWords()).toContain("Too many invite emails today.");
    expect(await copyLink()).toBe(lastLink());
  });

  it("Given a resend is on its way, then every way of the ready step is off, and on again with the new link", async () => {
    await inviteLuis("Email");
    const names = [
      "Send the email again",
      "Send as a text",
      "Send on WhatsApp",
      "Copy the link",
    ] as const;
    const off = () =>
      names.map((name) => {
        const way = readyWay(name);
        return way instanceof HTMLButtonElement && way.disabled;
      });
    const before = off();
    const release = hold("resendInvite");

    await press(readyWay("Send the email again"));
    const during = off();
    await act(async () => release());
    await calm();

    expect(before).toEqual([false, false, false, false]);
    expect(during).toEqual([true, true, true, true]);
    expect(off()).toEqual([false, false, false, false]);
    expect(await copyLink()).toBe(lastLink());
  });

  it("Given a resend is on its way, then Done and Invite another tech are off, so a failure is seen", async () => {
    await inviteLuis("Email");
    const off = () =>
      ["Done", "Invite another tech"].map(
        (name) =>
          [...document.querySelectorAll("button")].find((one) => one.textContent === name)
            ?.disabled,
      );
    const release = hold("resendInvite");

    await press(readyWay("Send the email again"));
    const during = off();
    await act(async () => release());
    await calm();

    expect(during).toEqual([true, true]);
    expect(off()).toEqual([false, false]);
  });

  it("Given Invite another tech, then an empty form shows and the link is nowhere on the page or in the cache", async () => {
    await inviteLuis("Text");
    const shownFirst = linkIsNowhere();

    await pressMain("Invite another tech");

    expect(shownFirst).toBe(false);
    expect([panelTitle(), field("Name").value, field("Mobile phone").value, pickedWay()]).toEqual([
      "Invite a tech",
      "",
      "",
      "Text",
    ]);
    expect(linkIsNowhere()).toBe(true);
  });

  it.each<[string, () => Promise<unknown>]>([
    ["Done", () => pressMain("Done")],
    ["X", () => pressMain("Close")],
    ["Escape", () => pressEscape(panel())],
  ])(
    "Given %s, then the panel closes and the link is nowhere on the page or in the cache",
    async (_way, close) => {
      await inviteLuis("Text");

      await close();

      expect(panel()).toBeNull();
      expect(linkIsNowhere()).toBe(true);
    },
  );
});

describe("invites: permissions", () => {
  const TEAM_CALLS = ["getBusinessSplit", "createInvite", "resendInvite", "cancelInvite"];

  it("Given a person with no `team.manage`, when they open Team, then no invite is asked, listed or offered", async () => {
    tomsInvite();
    auth.businesses = { [A]: without("team.manage") };

    await openPage("/team");

    expect(["listInvites", ...TEAM_CALLS].flatMap((route) => sentTo(route))).toEqual([]);
    expect(named(host, "Invite a tech")).toBeUndefined();
    expect(shown()).not.toContain("Tom Nguyen");
  });

  it("Given the owner of A and a tech of B, then create, resend, cancel and the split are only asked for A", async () => {
    // B sorts first by id.
    const early = "0193b6a0-7c00-7000-8000-000000000001";
    auth.businesses = { [early]: ["job.accept", "job.close"], [A]: EVERY };
    await inviteLuis("Email");
    await press(readyWay("Send the email again"));
    await pressMain("Done");
    await openWaiting("Luis Perez");
    await pressMain("Cancel invite");
    await press(named(confirm() ?? document.body, "Cancel invite"));

    const asked = TEAM_CALLS.map((route) => [
      route,
      [
        ...new Set(
          sentTo(route).map(({ input }) => input.body?.businessId ?? input.params?.businessId),
        ),
      ],
    ]);

    expect(asked).toEqual(TEAM_CALLS.map((route) => [route, [A]]));
  });

  const REFUSED: [string, string, () => Promise<void>][] = [
    ["createInvite", "permission_denied", () => pressMain(BUTTONS.WhatsApp)],
    ["createInvite", "not_found", () => pressMain(BUTTONS.WhatsApp)],
    ["createInvite", "no_business", () => pressMain(BUTTONS.WhatsApp)],
    ["resendInvite", "permission_denied", () => pressMain("Send a new link")],
    ["resendInvite", "no_business", () => pressMain("Send a new link")],
    [
      "cancelInvite",
      "permission_denied",
      async () => {
        await pressMain("Cancel invite");
        await press(named(confirm() ?? document.body, "Cancel invite"));
      },
    ],
  ];
  it.each(REFUSED)(
    "Given a create answers 403 or 404, or a resend or cancel 403, then the panel closes and no name, phone, email or link stays on screen (%s, %s)",
    async (route, code, send) => {
      tomsInvite();
      await openForm();
      if (route === "createInvite") await fillLuis("WhatsApp");
      else {
        await pressMain("Cancel");
        await openWaiting("Tom Nguyen");
      }
      const opened = panel() !== null;
      world.fails[route] = code;

      await send();

      expect(opened).toBe(true);
      expect(sentTo(route)).toHaveLength(1);
      expect(panel()).toBeNull();
      expect(confirm()).toBeNull();
      const held = [
        "Luis",
        "555-0163",
        LUIS_PHONE,
        "Tom",
        TOM_EMAIL,
        "Dani",
        "555-0142",
        TOKEN_MARK,
      ];
      expect(held.filter(pageHolds)).toEqual([]);
    },
  );

  const OPENED: [string, () => Promise<void>][] = [
    ["being typed", () => fillLuis("Text")],
    [
      "ready",
      async () => {
        await fillLuis("Text");
        await pressMain(BUTTONS.Text);
      },
    ],
    [
      "waiting",
      async () => {
        await pressMain("Cancel");
        await openWaiting("Tom Nguyen");
      },
    ],
  ];
  it.each(OPENED)(
    "Given the page changes from business A to B with an invite open, then the panel closes and nothing of A is on screen (%s)",
    async (_step, show) => {
      tomsInvite();
      await openForm();
      await show();
      const opened = panel() !== null;

      await setBusinesses({ [B]: EVERY });

      expect(opened).toBe(true);
      expect(panel()).toBeNull();
      const held = [
        "Luis",
        "555-0163",
        LUIS_PHONE,
        "Tom",
        TOM_EMAIL,
        "Dani",
        "Bright Home",
        TOKEN_MARK,
      ];
      expect(held.filter(pageHolds)).toEqual([]);
      expect(sentTo("listInvites").at(-1)?.input.query).toEqual({ businessId: B });
    },
  );
});
