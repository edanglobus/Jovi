// B290 acceptance: business setup step 3, invite the first technician, in a real DOM on the real
// router (root AuthGate) with the real Supabase adapter and the web API client on a stubbed fetch
// (no network).
// Spec: agent-os/specs/2026-12-19-1215-web-setup-invite
// Design: design/v4/onboarding/web-setup-5-invite.png
// B479 (agent-os/specs/2026-12-23-0045-web-invite-form-panel, Setup): the form inside is the shared
// one of Team (features/ui InviteBody), with its three ways and its ready step.
// Assumed markup: a bare page (the title is the <h1> inside <main>, no <nav>); each
// field is a `<label>` starting with the field's name holding its `<input>` (or `htmlFor` it), its
// line in the note the input's aria-describedby points to; "Send it by" is radios (`role="radio"`), the
// share is native radios in labels with the shared − and + stepper; "Open Messages" (or the picked way's
// button), "Skip for now", "Copy the link" (then "Copied") and, after
// the send, "Continue" are buttons. The step's page is SetupPage since B472
// (agent-os/specs/2026-12-23-1430-web-setup-last-steps); its picture and Ready are in setup-ready.dom.test.tsx.
import { readdirSync, readFileSync } from "node:fs";
import type { PhoneE164 } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  type ApiAnswer,
  CODE,
  CONFIGURED,
  loadPage,
  OWNER,
  OWNER_ACTIONS,
  stubBrowser,
} from "../../../test/auth.fake";
import {
  clearWays,
  readText,
  readWhatsApp,
  stubWays,
  browser as ways,
} from "../../../test/browser-ways.fake";
import { en } from "../../i18n/en";
// The first load of the whole router builds every page. Load it here, before a test's 5 s starts
// (B362, B409); each test still gets its own fresh copy from loadPage.
import "../../router";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LOGIN_PHONE = "+15552140198" as PhoneE164;
const API_URL = "https://api.example.com";
const PATH = "/setup/invite";
const TOKEN = "k7Qx9-setup-invite-token";
const LINK = `https://app.example.com/join#t=${TOKEN}`;
const INVITE_ID = "0193b6a0-7c00-7000-8000-0000000002e5";
const FAILED = "The invite didn't go out. Try again.";
const ALREADY = "This person is already on your team.";
const SEND = "Open Messages";
const NAMES: Record<string, string> = {
  "0193b6a0-7c00-7000-8000-00000000000a": "Bright Home Services",
  "0193b6a0-7c00-7000-8000-00000000000b": "Lakeside Repairs",
};

/** "hold": the call never answers (until `release`). */
type InviteAnswer = ApiAnswer | "hold";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** POST /v1/invites, and the reads the form makes (split, business names), on top of the auth fake's fetch. Every other call goes to the auth fake. */
function stubInvites(
  fetch: ReturnType<typeof stubBrowser>["fetch"],
  answer: InviteAnswer | undefined,
  held: Promise<void>,
  again: ApiAnswer | undefined,
  expiresAt: string,
) {
  const other = fetch.getMockImplementation();
  const invite = async (body: Record<string, unknown>) => {
    if (answer === "hold") await held;
    if (answer === "network") throw new TypeError("fetch failed");
    if (answer && answer !== "hold" && answer.status >= 300) {
      return json(answer.status, { error: { code: answer.code ?? "failed", message: "No" } });
    }
    return json(201, {
      invite: {
        id: INVITE_ID,
        businessId: body.businessId,
        phone: body.phone ?? null,
        email: body.email ?? null,
        channel: body.channel ?? null,
        name: body.name,
        techPercent: body.techPercent ?? 35,
        expiresAt,
      },
      token: TOKEN,
      link: LINK,
      ...(body.channel === "email" && { emailSent: true }),
    });
  };
  const resend = () => {
    if (!again || again === "network") throw new TypeError("fetch failed");
    return json(again.status, { error: { code: again.code ?? "failed", message: "No" } });
  };
  const read = (path: string) => {
    if (path === "/v1/me/businesses") {
      const businesses = Object.entries(NAMES).map(([id, name]) => ({
        id,
        name,
        owner: true,
        features: [],
      }));
      return json(200, { businesses });
    }
    if (path === "/v1/calendar") {
      const day = { from: "2026-12-19", days: 1, techs: [], jobs: [] };
      return json(200, { timeZone: "America/Chicago", ...day });
    }
    const businessId = /^\/v1\/businesses\/([^/]+)\/split$/.exec(path)?.[1];
    return businessId ? json(200, { split: { businessId, defaultTechPercent: 35 } }) : null;
  };
  const answerOf = (method: string, path: string, init?: RequestInit) => {
    if (path === `/v1/invites/${INVITE_ID}/resend`) return resend();
    if (method === "POST" && path === "/v1/invites") {
      return invite(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
    }
    return method === "GET" ? read(path) : null;
  };
  fetch.mockImplementation(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input), "http://x");
    const method = (init?.method ?? "GET").toUpperCase();
    const known = String(url).startsWith(API_URL) ? answerOf(method, url.pathname, init) : null;
    if (known) return known;
    if (!other) throw new Error("No fetch to fall back to");
    return other(input, init);
  });
}

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  stubWays();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  clearWays();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const text = () => words(host);
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const button = (label: string) => buttons().find((each) => words(each) === label);

/** The field whose label starts with `label`, or undefined. */
function maybeField(label: string): HTMLInputElement | undefined {
  const found = [...host.querySelectorAll("label")].find((one) => words(one).startsWith(label));
  const input =
    found?.querySelector("input") ??
    (found?.htmlFor ? host.querySelector(`#${CSS.escape(found.htmlFor)}`) : null);
  return input instanceof HTMLInputElement ? input : undefined;
}

function field(label: string): HTMLInputElement {
  const input = maybeField(label);
  if (!input) throw new Error(`No field "${label}" on the page`);
  return input;
}

/** The field's note: its line or hint. */
const note = (label: string) =>
  words(document.getElementById(field(label).getAttribute("aria-describedby") ?? ""));

async function fill(parts: { phone?: string; name?: string } = {}) {
  await act(async () => type(field("Mobile phone"), parts.phone ?? "347-555-0112"));
  await act(async () => type(field("Name"), parts.name ?? "Dani Levi"));
}
const wayRadios = () => [...host.querySelectorAll<HTMLElement>('[role="radio"]')];
async function pickWay(name: string) {
  const way = wayRadios().find((one) => words(one) === name);
  if (!way) throw new Error(`No way "${name}" on the page`);
  await act(async () => way.click());
}
/** A share choice by the start of its words. */
const share = (name: string) =>
  [...host.querySelectorAll<HTMLInputElement>("input[type=radio]")].find((one) =>
    words(one.closest("label")).includes(name),
  );
/** "Another share", one step over the 35% default. */
async function pickOwnShare() {
  const own = share("Another share");
  if (!own) throw new Error("No share of their own on the page");
  await act(async () => own.click());
  const raise = host.querySelector<HTMLElement>('button[aria-label="Raise share"]');
  if (!raise) throw new Error("No share stepper on the page");
  await act(async () => raise.click());
}

const typed = () => ["Mobile phone", "Name"].map((label) => field(label).value);

async function press(label: string) {
  const target = button(label);
  if (!target) throw new Error(`No "${label}" button on the page`);
  await act(async () => {
    if (target.type === "submit" && target.form) target.form.requestSubmit(target);
    else target.click();
  });
}

interface OpenOptions {
  /** The token's businesses. Default: business A with the owner's actions. */
  businesses?: Record<string, readonly string[]>;
  invite?: InviteAnswer;
  /** What a resend answers. Default: no answer. */
  again?: ApiAnswer;
  /** When the link of a new invite ends. */
  expiresAt?: string;
  /** Where the router starts. Default the step 3 path. */
  at?: string;
}

/** Signed in, on the real router at the step 3 path. */
async function open(options: OpenOptions = {}) {
  const browser = stubBrowser({
    businesses: (options.businesses ?? { [A]: OWNER_ACTIONS }) as never,
  });
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const expiresAt = options.expiresAt ?? "2026-12-26T18:00:00.000Z";
  stubInvites(browser.fetch, options.invite, held, options.again, expiresAt);
  const { auth } = await loadPage(CONFIGURED);
  const { authClient, sessionStore } = auth.getWebAuth();
  await act(async () => {
    await sessionStore.start();
    await authClient.verifyCode(LOGIN_PHONE, CODE);
  });
  // A variable path, imported after loadPage so the router shares its auth module.
  const door = "../../router";
  const { routeTree } = (await import(/* @vite-ignore */ door)) as typeof import("../../router");
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [options.at ?? PATH] }),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  );
  const invites = () => browser.apiCallsTo("POST", "/v1/invites");
  const pathname = () => router.state.location.pathname;
  return { ...browser, auth, router, pathname, invites, release };
}

/** Open the step 3 page and wait for its form. */
async function openLoaded(options: OpenOptions = {}) {
  const page = await open(options);
  await vi.waitFor(() => expect(button(SEND)).toBeDefined());
  return page;
}

const atHome = (page: { pathname: () => string }) =>
  vi.waitFor(() => expect(page.pathname()).toBe("/"));

const atReady = (page: { pathname: () => string }) =>
  vi.waitFor(() => expect(page.pathname()).toBe("/setup/ready"));

describe("page (B290)", () => {
  it('Given an owner on `/setup/invite`, when the page shows, then it has "Invite your first tech", "Step 5 of 6", the shared form with "The same as the other techs" picked, "Open Messages", Back and "Skip for now", with no workspace sidebar (B472)', async () => {
    const page = await open();

    await vi.waitFor(() =>
      expect(host.querySelector("main h1")?.textContent).toBe("Invite your first tech"),
    );

    expect(page.pathname()).toBe(PATH);
    expect(text()).toContain("Step 5 of 6");
    expect(text()).toContain("They get a link, make a login and see the jobs you send them.");
    expect(button("Back")).toBeDefined();
    expect(button("Finish later")).toBeUndefined();
    expect(maybeField("Mobile phone")).toBeDefined();
    expect(maybeField("Name")).toBeDefined();
    expect(share("The same as the other techs")?.checked).toBe(true);
    expect(button(SEND)).toBeDefined();
    expect(button("Skip for now")).toBeDefined();
    expect(host.querySelector("nav")).toBeNull();
  });

  it("Given `/setup/invite`, then it is the same form with the same three ways, with Skip and no sidebar (B479)", async () => {
    await openLoaded();
    const ui = (await import("../ui")) as Record<string, unknown>;
    const seen = [];

    for (const way of ["Email", "WhatsApp", "Text"]) {
      await pickWay(way);
      seen.push([
        maybeField("Email") ? "Email" : "Mobile phone",
        ["Open Messages", "Open WhatsApp", "Send email invite"].filter((name) => button(name)),
      ]);
    }

    expect(ui.InviteBody).toBeTypeOf("function");
    expect(wayRadios().map(words)).toEqual(["Text", "WhatsApp", "Email"]);
    expect(seen).toEqual([
      ["Email", ["Send email invite"]],
      ["Mobile phone", ["Open WhatsApp"]],
      ["Mobile phone", ["Open Messages"]],
    ]);
    await vi.waitFor(() =>
      expect(text()).toContain("Bright Home Services invited you to join the team on Servlex:"),
    );
    expect(button("Skip for now")).toBeDefined();
    expect(host.querySelector("nav")).toBeNull();
  });

  it("Given a signed-in person whose token holds no business with `team.manage`, when `/setup/invite` opens, then the web home shows and no invite call is made", async () => {
    const page = await open({ businesses: OWNER });

    await atHome(page);

    expect(page.invites()).toEqual([]);
  });
});

describe("skip (B290)", () => {
  it('Given the invite page, when "Skip for now" is pressed, then Ready opens and no invite is sent (B472)', async () => {
    const page = await openLoaded();
    await fill();

    await press("Skip for now");

    await atReady(page);
    expect(page.invites()).toEqual([]);
  });
});

describe("send (B290)", () => {
  it('Given phone "347-555-0112", name " Dani Levi " and a share of 36% only for Dani, when "Open Messages" is pressed, then `POST /v1/invites` gets the business id, channel `text`, phone "+13475550112", name "Dani Levi" and techPercent 36', async () => {
    const page = await openLoaded();
    await fill({ phone: "347-555-0112", name: " Dani Levi " });
    await pickOwnShare();

    await press(SEND);

    await vi.waitFor(() => expect(page.invites()).toHaveLength(1));
    expect(page.invites()[0]?.body).toEqual({
      businessId: A,
      channel: "text",
      phone: "+13475550112",
      name: "Dani Levi",
      techPercent: 36,
    });
  });

  it('Given the default share, when "Open Messages" is pressed, then the body has no techPercent (business default)', async () => {
    const page = await openLoaded();
    await fill();

    await press(SEND);

    await vi.waitFor(() => expect(page.invites()).toHaveLength(1));
    expect(page.invites()[0]?.body).toEqual({
      businessId: A,
      channel: "text",
      phone: "+13475550112",
      name: "Dani Levi",
    });
  });

  it.each([
    ["a bad phone", { phone: "12" }, "Mobile phone", "Check the phone number and its country"],
    ["an empty name", { name: "  " }, "Name", "Add their name"],
  ] as [string, Record<string, string>, string, string][])(
    'Given a bad phone or an empty name (%s), when "Open Messages" is pressed, then the field shows its line and no call is made',
    async (_case, parts, label, line) => {
      const page = await openLoaded();
      await fill(parts);

      await press(SEND);

      await vi.waitFor(() => expect(note(label)).toBe(line));
      expect(page.invites()).toEqual([]);
      expect(page.pathname()).toBe(PATH);
    },
  );

  it('Given a bad phone and an empty name together, when "Open Messages" is pressed, then both fields show their line at once and no call is made', async () => {
    const page = await openLoaded();
    await fill({ phone: "12", name: "" });

    await press(SEND);

    await vi.waitFor(() =>
      expect(note("Mobile phone")).toBe("Check the phone number and its country"),
    );
    expect(note("Name")).toBe("Add their name");
    expect(page.invites()).toEqual([]);
  });

  it('Given a send is running, when "Open Messages" is pressed again, then no second call is made', async () => {
    const page = await openLoaded({ invite: "hold" });
    await fill();

    await press(SEND);
    await act(async () => button(SEND)?.click());
    await act(async () => button(SEND)?.form?.requestSubmit());
    page.release();

    await vi.waitFor(() => expect(button("Copy the link")).toBeDefined());
    expect(page.invites()).toHaveLength(1);
  });
});

describe("after the invite (B290)", () => {
  it("Given an invite was made there, then the ready state shows with Continue and no Skip or Back, and Continue opens Ready (B472)", async () => {
    const page = await openLoaded();
    await fill();

    await press(SEND);

    await vi.waitFor(() => expect(button("Continue")).toBeDefined());
    expect(button("Skip for now")).toBeUndefined();
    expect(button("Back")).toBeUndefined();
    expect(text()).toContain("Did the message to Dani go out?");
    expect(text()).toContain("Dani Levi");
    expect(text()).toMatch(/Waiting to join, works until Dec 2\d/);
    expect(button(SEND)).toBeUndefined();
    expect(maybeField("Mobile phone")).toBeUndefined();
    expect(ways.texts.map(readText)).toEqual([
      {
        to: "+13475550112",
        body: `Bright Home Services invited you to join the team on Servlex: ${LINK}`,
      },
    ]);
    await press("Continue");
    await atReady(page);
  });

  // Spec: agent-os/specs/2026-12-25-1832-web-notices-and-dates (B603).
  it("Given setup's invite step, when the invite is ready, then its date is the business's day too", async () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    // 11 PM on Dec 29 in Chicago, where the business is.
    await openLoaded({ expiresAt: "2026-12-30T05:00:00.000Z" });
    await fill();

    await press(SEND);

    await vi.waitFor(() => expect(text()).toContain("Waiting to join, works until Dec 29"));
  });

  it('Given the ready state, when "Copy the link" is pressed, then the link is copied and it reads "Copied"', async () => {
    await openLoaded();
    await fill();
    await press(SEND);
    await vi.waitFor(() => expect(button("Copy the link")).toBeDefined());

    await press("Copy the link");

    await vi.waitFor(() => expect(button("Copied")).toBeDefined());
    expect(ways.copied).toEqual([LINK]);
  });
});

describe("errors (B290)", () => {
  it('Given the API answers 409 `already_member`, when it shows, then "This person is already on your team." shows and every typed value is kept', async () => {
    const page = await openLoaded({ invite: { status: 409, code: "already_member" } });
    await fill({ name: " Dani Levi " });
    const before = typed();

    await press(SEND);

    await vi.waitFor(() => expect(text()).toContain(ALREADY));
    expect(typed()).toEqual(before);
    expect(page.pathname()).toBe(PATH);
  });

  it.each([
    ["403", { status: 403, code: "permission_denied" }],
    ["404", { status: 404, code: "not_found" }],
    ["503", { status: 503, code: "database_busy" }],
  ] as [string, ApiAnswer][])(
    'Given the API answers 403, 404 or 503 (%s), when it shows, then "The invite didn\'t go out. Try again." shows, the page stays and every typed value is kept',
    async (_case, answer) => {
      const page = await openLoaded({ invite: answer });
      await fill();
      const before = typed();

      await press(SEND);

      await vi.waitFor(() => expect(text()).toContain(FAILED));
      expect(page.pathname()).toBe(PATH);
      expect(typed()).toEqual(before);
      expect(button(SEND)).toBeDefined();
    },
  );
});

describe("a resend and the end of the session (B479)", () => {
  /** The link in words, attributes and typed values. */
  const holdsToken = () =>
    document.body.outerHTML.includes(TOKEN) ||
    [...document.querySelectorAll("input")].some((one) => one.value.includes(TOKEN));
  async function sendByEmail(name: string) {
    await fill();
    await pickWay("Email");
    await act(async () => type(field("Email"), "dani@example.com"));
    await press("Send email invite");
    await vi.waitFor(() => expect(button(name)).toBeDefined());
  }

  it.each([
    ["403", { status: 403, code: "permission_denied" }, "The owner manages the team"],
    ["no answer", "network", "Check the waiting list in Team"],
  ] as [string, ApiAnswer, string][])(
    "Given a resend in setup answers 403 or nothing, then the old link is gone, a line says why and Continue opens Ready (%s)",
    async (_case, again, line) => {
      const page = await openLoaded({ again });
      await sendByEmail("Send the email again");
      ways.refusesCopy = true;
      await press("Copy the link");
      await vi.waitFor(() => expect(holdsToken()).toBe(true));

      await press("Send the email again");

      await vi.waitFor(() => expect(text()).toContain(line));
      expect(holdsToken()).toBe(false);
      expect(button("Copy the link")).toBeUndefined();
      expect(button("Send the email again")).toBeUndefined();
      await press("Continue");
      await atReady(page);
    },
  );

  it("Given the ready step, when the session ends, then no link stays on screen", async () => {
    const page = await openLoaded();
    await fill();
    await press(SEND);
    await vi.waitFor(() => expect(button("Copy the link")).toBeDefined());
    ways.refusesCopy = true;
    await press("Copy the link");
    await vi.waitFor(() => expect(holdsToken()).toBe(true));

    await act(async () => page.auth.logOut());

    await vi.waitFor(() => expect(button("Continue")).toBeUndefined());
    expect(holdsToken()).toBe(false);
  });

  it("Given a WhatsApp send on its way, when the session ends, then its tab closes and the late answer shows no link", async () => {
    const page = await openLoaded({ invite: "hold" });
    await fill();
    await pickWay("WhatsApp");
    await press("Open WhatsApp");
    const opened = ways.tabs.map((tab) => tab.closed);

    await act(async () => page.auth.logOut());
    await vi.waitFor(() => expect(button("Open WhatsApp")).toBeUndefined());
    const closed = ways.tabs.map((tab) => tab.closed);
    await act(async () => {
      page.release();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(opened).toEqual([false]);
    expect(closed).toEqual([true]);
    expect(ways.tabs.map((tab) => tab.url)).toEqual([""]);
    expect(holdsToken()).toBe(false);
  });
});

describe("team keeps working (B290)", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

  /** Every non-test source file under a folder, relative to this one. */
  function sources(folder: string): string[] {
    const base = new URL(folder, import.meta.url);
    return (readdirSync(base, { recursive: true }) as string[])
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .map((file) => readFileSync(new URL(file, `${base.href}/`), "utf8"));
  }

  it("Given the invite checks, link and send moved to `features/ui`, when the Team page invites, then its existing tests pass unchanged and `features/setup` imports nothing from `features/team`", async () => {
    const ui = (await import("../ui")) as Record<string, unknown>;
    const moved = [
      "EMPTY_INVITE",
      "checkInvite",
      "inviteErrorText",
      "inviteMessage",
      "readSplit",
      "useInvite",
      "InviteBody",
      "ShareChoices",
    ];
    const setupFiles = sources(".");
    const teamFiles = sources("../team");

    const missing = moved.filter((name) => ui[name] === undefined);

    expect(missing).toEqual([]);
    expect(setupFiles.filter((source) => /from\s+["'][^"']*\/team["'/]/.test(source))).toEqual([]);
    expect(setupFiles.some((source) => /setup-invite|SETUP_INVITE_PATH/.test(source))).toBe(true);
    expect(read("../team/api.ts")).not.toMatch(/export const (sendInvite|readSplit)\b/);
    expect(read("../team/team.ts")).not.toMatch(/export function checkInvite\b/);
    expect(teamFiles.some((source) => /useInvite|InviteBody/.test(source))).toBe(true);
  });
});

describe("own business (B291)", () => {
  // Spec: agent-os/specs/2026-12-19-1245-setup-own-business
  const B = "0193b6a0-7c00-7000-8000-00000000000b";
  const C = "0193b6a0-7c00-7000-8000-00000000000c";
  const BOTH = { [A]: OWNER_ACTIONS, [B]: OWNER_ACTIONS };

  it('Given a token with `team.manage` in A and B (A\'s id lower), when "Open Messages" is pressed on `/setup/invite?businessId=B`, then `POST /v1/invites` gets business B', async () => {
    const page = await openLoaded({ businesses: BOTH, at: `${PATH}?businessId=${B}` });
    await fill();

    await press(SEND);

    await vi.waitFor(() => expect(page.invites()).toHaveLength(1));
    expect(page.invites()[0]?.body.businessId).toBe(B);
  });

  it("Given two businesses, then the invite and its message are for the one in the address (B479)", async () => {
    const page = await openLoaded({ businesses: BOTH, at: `${PATH}?businessId=${B}` });
    await fill();
    await pickWay("WhatsApp");
    await vi.waitFor(() => expect(text()).toContain("Lakeside Repairs invited you"));

    await press("Open WhatsApp");

    await vi.waitFor(() => expect(ways.tabs[0]?.url).toMatch(/^https:/));
    expect(page.invites().map(({ body }) => body)).toEqual([
      { businessId: B, channel: "whatsapp", phone: "+13475550112", name: "Dani Levi" },
    ]);
    expect(readWhatsApp(ways.tabs[0]?.url)).toMatchObject({
      to: "13475550112",
      body: `Lakeside Repairs invited you to join the team on Servlex: ${LINK}`,
    });
    expect(text()).not.toContain("Bright Home Services");
  });

  it.each([
    ["not in the token", { [A]: OWNER_ACTIONS }, C],
    ["in the token without it", { [A]: OWNER_ACTIONS, [B]: ["job.create"] }, B],
  ] as [string, Record<string, readonly string[]>, string][])(
    "Given `businessId` names a business the token does not hold with `team.manage` (%s), when step 3 opens, then the web home shows and no invite call is made",
    async (_case, businesses, wanted) => {
      const page = await open({ businesses, at: `${PATH}?businessId=${wanted}` });

      await atHome(page);

      expect(page.invites()).toEqual([]);
    },
  );

  it('Given no `businessId` and exactly one business with `team.manage`, when "Open Messages" is pressed, then the invite goes to that business', async () => {
    const page = await openLoaded({ businesses: { [A]: ["job.create"], [B]: OWNER_ACTIONS } });
    await fill();

    await press(SEND);

    await vi.waitFor(() => expect(page.invites()).toHaveLength(1));
    expect(page.invites()[0]?.body.businessId).toBe(B);
  });

  it("Given no `businessId` and two businesses with `team.manage`, when step 3 opens, then the web home shows and no call is made", async () => {
    const page = await open({ businesses: BOTH });

    await atHome(page);

    expect(page.invites()).toEqual([]);
  });

  it("Given `/setup/invite?businessId=B` is reloaded, when it shows, then it still invites into B", async () => {
    const at = `${PATH}?businessId=${B}`;
    await openLoaded({ businesses: BOTH, at });
    act(() => root.unmount());
    root = createRoot(host);
    const reloaded = await openLoaded({ businesses: BOTH, at });
    await fill();

    await press(SEND);

    await vi.waitFor(() => expect(reloaded.invites()).toHaveLength(1));
    expect(reloaded.invites()[0]?.body.businessId).toBe(B);
    expect(reloaded.router.state.location.search).toEqual({ businessId: B });
  });
});

describe("text and styles (B290)", () => {
  const known = Object.values(en)
    .filter((entry): entry is string => typeof entry === "string")
    .map(
      (word) =>
        new RegExp(
          `^${word
            .split(/\{[a-zA-Z]+\}/)
            .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
            .join(".+")}$`,
        ),
    );

  const ATTRIBUTES = ["placeholder", "aria-label", "title", "alt"];

  /** Words in the page's <main>, text nodes and attributes people read or hear. */
  function wordsOnPage(): string[] {
    const main = host.querySelector("main");
    if (!main) return ["(no main)"];
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const word = node.textContent?.trim();
      if (word) found.push(word);
    }
    const attributes = [
      ...main.querySelectorAll("[placeholder], [aria-label], [title], [alt]"),
    ].flatMap((element) =>
      ATTRIBUTES.map((name) => element.getAttribute(name)?.trim() ?? "").filter(Boolean),
    );
    return [...found, ...attributes];
  }

  function rawColorsOnPage(): string[] {
    const colorName = /color|background|border|outline|fill|stroke|shadow/i;
    return [...host.querySelectorAll<HTMLElement>("[style]")]
      .flatMap((element) =>
        Array.from({ length: element.style.length }, (_, index) => element.style.item(index))
          .filter((name) => colorName.test(name))
          .map((name) => `${name}: ${element.style.getPropertyValue(name)}`),
      )
      .filter((declaration) =>
        /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(|\b(?:white|black|red|green|blue|gray|grey)\b/i.test(
          declaration.replace(/var\([^)]*\)/g, ""),
        ),
      );
  }

  it("Given the step 3 page, then every word comes from `t()` and every color from a `tokens.css` variable", async () => {
    await openLoaded();
    const shownWords = wordsOnPage();
    const colors = rawColorsOnPage();
    await fill({ phone: "12", name: "" });
    await press(SEND);
    const lineWords = wordsOnPage();
    colors.push(...rawColorsOnPage());
    await fill();
    await press(SEND);
    await vi.waitFor(() => expect(button("Copy the link")).toBeDefined());
    // The name is data, not words.
    const linkWords = wordsOnPage().filter((word) => word !== "Dani Levi" && word !== "DL");
    colors.push(...rawColorsOnPage());

    const leftovers = [...shownWords, ...lineWords, ...linkWords].filter(
      (word) => !known.some((re) => re.test(word)),
    );

    expect(shownWords).toContain("Invite your first tech");
    expect(leftovers).toEqual([]);
    expect(colors).toEqual([]);
  });
});
