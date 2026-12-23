// B290 acceptance: business setup step 3, invite the first technician, in a real DOM on the real
// router (root AuthGate) with the real Supabase adapter and the web API client on a stubbed fetch
// (no network).
// Spec: agent-os/specs/2026-12-19-1215-web-setup-invite
// Design: design/web/new-business-setup-team-and-roles/setup-invite-first-technician-step-3.png
// Assumed markup: a bare page (AuthCard: the title is the <h1> inside <main>, no <nav>); each
// field is a `<label>` starting with the field's name holding its `<input>` (or `htmlFor` it), its
// line or hint in the note the input's aria-describedby points to (as TextField and AuthField do);
// "Send invite", "Skip, I work alone", "Copy link" (then "Copied") and "Done" are buttons; the join
// link shows as text or as a read-only input's value; page lines are role="alert".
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
const ALREADY = "This phone is already on your team";

/** "hold": the call never answers (until `release`). */
type InviteAnswer = ApiAnswer | "hold";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** POST /v1/invites on top of the auth fake's fetch. Every other call goes to the auth fake. */
function stubInvites(
  fetch: ReturnType<typeof stubBrowser>["fetch"],
  answer: InviteAnswer | undefined,
  held: Promise<void>,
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
        phone: "+13475550112",
        email: null,
        channel: null,
        name: body.name,
        techPercent: body.techPercent ?? 40,
        expiresAt: "2026-12-26T18:00:00.000Z",
      },
      token: TOKEN,
      link: LINK,
    });
  };
  fetch.mockImplementation(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input), "http://x");
    const method = (init?.method ?? "GET").toUpperCase();
    if (String(url).startsWith(API_URL) && method === "POST" && url.pathname === "/v1/invites") {
      return invite(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
    }
    if (!other) throw new Error("No fetch to fall back to");
    return other(input, init);
  });
}

let host: HTMLElement;
let root: Root;
const clipboard = { writeText: vi.fn(async (_text: string) => undefined) };

beforeEach(() => {
  clipboard.writeText.mockClear();
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: clipboard });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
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
/** Text and every field's value: a link in a read-only input counts as shown. */
const everything = () =>
  [text(), ...[...host.querySelectorAll("input")].map((one) => one.value)].join(" ");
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

async function fill(parts: { phone?: string; name?: string; share?: string } = {}) {
  await act(async () => type(field("Phone number"), parts.phone ?? "(347) 555-0112"));
  await act(async () => type(field("Name"), parts.name ?? "Dani Levi"));
  await act(async () => type(field("Tech share"), parts.share ?? "35"));
}

const typed = () => ["Phone number", "Name", "Tech share"].map((label) => field(label).value);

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
  stubInvites(browser.fetch, options.invite, held);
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
  return { ...browser, router, pathname, invites, release };
}

/** Open the step 3 page and wait for its form. */
async function openLoaded(options: OpenOptions = {}) {
  const page = await open(options);
  await vi.waitFor(() => expect(button("Send invite")).toBeDefined());
  return page;
}

const atHome = (page: { pathname: () => string }) =>
  vi.waitFor(() => expect(page.pathname()).toBe("/"));

describe("page (B290)", () => {
  it('Given an owner on `/setup/invite`, when the page shows, then it has "Invite your first technician", "Step 4 of 4 · You get a link to send them by text or chat.", the fields "Phone number", "Name" and "Tech share" (placeholder "Business default", hint "You can change it per job"), "Send invite" and "Skip, I work alone", with no workspace sidebar', async () => {
    const page = await open();

    await vi.waitFor(() =>
      expect(host.querySelector("main h1")?.textContent).toBe("Invite your first technician"),
    );

    expect(page.pathname()).toBe(PATH);
    expect(text()).toContain("Step 4 of 4 · You get a link to send them by text or chat.");
    expect(maybeField("Phone number")).toBeDefined();
    expect(maybeField("Name")).toBeDefined();
    expect(field("Tech share").placeholder).toBe("Business default");
    expect(note("Tech share")).toBe("You can change it per job");
    expect(button("Send invite")).toBeDefined();
    expect(button("Skip, I work alone")).toBeDefined();
    expect(host.querySelector("nav")).toBeNull();
  });

  it("Given a signed-in person whose token holds no business with `team.manage`, when `/setup/invite` opens, then the web home shows and no invite call is made", async () => {
    const page = await open({ businesses: OWNER });

    await atHome(page);

    expect(page.invites()).toEqual([]);
  });
});

describe("skip (B290)", () => {
  it('Given the invite page, when "Skip, I work alone" is pressed, then the web home shows and no API call is made', async () => {
    const page = await openLoaded();
    await fill();

    await press("Skip, I work alone");

    await atHome(page);
    expect(page.invites()).toEqual([]);
  });
});

describe("send (B290)", () => {
  it('Given phone "(347) 555-0112", name " Dani Levi " and share "35%", when "Send invite" is pressed, then `POST /v1/invites` gets the business id, phone "+13475550112", name "Dani Levi" and techPercent 35', async () => {
    const page = await openLoaded();
    await fill({ phone: "(347) 555-0112", name: " Dani Levi ", share: "35%" });

    await press("Send invite");

    await vi.waitFor(() => expect(page.invites()).toHaveLength(1));
    expect(page.invites()[0]?.body).toEqual({
      businessId: A,
      phone: "+13475550112",
      name: "Dani Levi",
      techPercent: 35,
    });
  });

  it('Given an empty share, when "Send invite" is pressed, then the body has no techPercent (business default)', async () => {
    const page = await openLoaded();
    await fill({ share: "" });

    await press("Send invite");

    await vi.waitFor(() => expect(page.invites()).toHaveLength(1));
    expect(page.invites()[0]?.body).toEqual({
      businessId: A,
      phone: "+13475550112",
      name: "Dani Levi",
    });
  });

  it.each([
    ["a bad phone", { phone: "12" }, "Phone number", "Check the phone number"],
    ["an empty name", { name: "  " }, "Name", "Add their name"],
    ["a share of 101", { share: "101" }, "Tech share", "Use a whole number from 0 to 100"],
    ["a share of 12.5", { share: "12.5" }, "Tech share", "Use a whole number from 0 to 100"],
    ["a share of -3", { share: "-3" }, "Tech share", "Use a whole number from 0 to 100"],
  ] as [string, Record<string, string>, string, string][])(
    'Given a bad phone, an empty name, or a share that is not a whole number from 0 to 100 (%s), when "Send invite" is pressed, then each field shows its line ("Check the phone number", "Add their name", "Use a whole number from 0 to 100") and no call is made',
    async (_case, parts, label, line) => {
      const page = await openLoaded();
      await fill(parts);

      await press("Send invite");

      await vi.waitFor(() => expect(note(label)).toBe(line));
      expect(page.invites()).toEqual([]);
      expect(page.pathname()).toBe(PATH);
    },
  );

  it('Given a bad phone, an empty name and a bad share together, when "Send invite" is pressed, then every field shows its line at once and no call is made', async () => {
    const page = await openLoaded();
    await fill({ phone: "12", name: "", share: "abc" });

    await press("Send invite");

    await vi.waitFor(() => expect(note("Phone number")).toBe("Check the phone number"));
    expect(note("Name")).toBe("Add their name");
    expect(note("Tech share")).toBe("Use a whole number from 0 to 100");
    expect(page.invites()).toEqual([]);
  });

  it('Given a send is running, when "Send invite" is pressed again, then no second call is made', async () => {
    const page = await openLoaded({ invite: "hold" });
    await fill();

    await press("Send invite");
    await act(async () => button("Send invite")?.click());
    await act(async () => button("Send invite")?.form?.requestSubmit());
    page.release();

    await vi.waitFor(() => expect(everything()).toContain(LINK));
    expect(page.invites()).toHaveLength(1);
  });
});

describe("after the invite (B290)", () => {
  it('Given `POST /v1/invites` answers 201 with a token, when it shows, then the card shows the join link made from that token, "Copy link" and "Done", and the form is gone', async () => {
    await openLoaded();
    await fill();

    await press("Send invite");

    await vi.waitFor(() => expect(everything()).toContain(LINK));
    expect(button("Copy link")).toBeDefined();
    expect(button("Done")).toBeDefined();
    expect(button("Send invite")).toBeUndefined();
    expect(maybeField("Phone number")).toBeUndefined();
    expect(maybeField("Tech share")).toBeUndefined();
  });

  it('Given the join link, when "Copy link" is pressed, then the link is copied and the button reads "Copied"', async () => {
    await openLoaded();
    await fill();
    await press("Send invite");
    await vi.waitFor(() => expect(button("Copy link")).toBeDefined());

    await press("Copy link");

    await vi.waitFor(() => expect(button("Copied")).toBeDefined());
    expect(clipboard.writeText).toHaveBeenCalledWith(LINK);
  });

  it('Given the join link, when "Done" is pressed, then the web home shows', async () => {
    const page = await openLoaded();
    await fill();
    await press("Send invite");
    await vi.waitFor(() => expect(button("Done")).toBeDefined());

    await press("Done");

    await atHome(page);
  });
});

describe("errors (B290)", () => {
  it('Given the API answers 409 `already_member`, when it shows, then "This phone is already on your team" shows and every typed value is kept', async () => {
    const page = await openLoaded({ invite: { status: 409, code: "already_member" } });
    await fill({ name: " Dani Levi ", share: "35%" });
    const before = typed();

    await press("Send invite");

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

      await press("Send invite");

      await vi.waitFor(() => expect(text()).toContain(FAILED));
      expect(page.pathname()).toBe(PATH);
      expect(typed()).toEqual(before);
      expect(button("Send invite")).toBeDefined();
    },
  );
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
      "canSendInvite",
      "inviteErrorText",
      "sendInvite",
      "InviteLink",
    ];
    const setupFiles = sources(".");
    const teamFiles = sources("../team");

    const missing = moved.filter((name) => ui[name] === undefined);

    expect(missing).toEqual([]);
    expect(setupFiles.filter((source) => /from\s+["'][^"']*\/team["'/]/.test(source))).toEqual([]);
    expect(setupFiles.some((source) => /setup-invite|SETUP_INVITE_PATH/.test(source))).toBe(true);
    expect(read("../team/api.ts")).not.toMatch(/export const sendInvite\b/);
    expect(read("../team/team.ts")).not.toMatch(/export function checkInvite\b/);
    expect(teamFiles.some((source) => /checkInvite|sendInvite|InviteLink/.test(source))).toBe(true);
  });
});

describe("own business (B291)", () => {
  // Spec: agent-os/specs/2026-12-19-1245-setup-own-business
  const B = "0193b6a0-7c00-7000-8000-00000000000b";
  const C = "0193b6a0-7c00-7000-8000-00000000000c";
  const BOTH = { [A]: OWNER_ACTIONS, [B]: OWNER_ACTIONS };

  it('Given a token with `team.manage` in A and B (A\'s id lower), when "Send invite" is pressed on `/setup/invite?businessId=B`, then `POST /v1/invites` gets business B', async () => {
    const page = await openLoaded({ businesses: BOTH, at: `${PATH}?businessId=${B}` });
    await fill();

    await press("Send invite");

    await vi.waitFor(() => expect(page.invites()).toHaveLength(1));
    expect(page.invites()[0]?.body.businessId).toBe(B);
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

  it('Given no `businessId` and exactly one business with `team.manage`, when "Send invite" is pressed, then the invite goes to that business', async () => {
    const page = await openLoaded({ businesses: { [A]: ["job.create"], [B]: OWNER_ACTIONS } });
    await fill();

    await press("Send invite");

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

    await press("Send invite");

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
    await fill({ phone: "12", name: "", share: "abc" });
    await press("Send invite");
    const lineWords = wordsOnPage();
    colors.push(...rawColorsOnPage());
    await fill();
    await press("Send invite");
    await vi.waitFor(() => expect(button("Copy link")).toBeDefined());
    // The link is data, not words: it is the field's value.
    const linkWords = wordsOnPage().filter((word) => word !== LINK);
    colors.push(...rawColorsOnPage());

    const leftovers = [...shownWords, ...lineWords, ...linkWords].filter(
      (word) => !known.some((re) => re.test(word)),
    );

    expect(shownWords).toContain("Invite your first technician");
    expect(leftovers).toEqual([]);
    expect(colors).toEqual([]);
  });
});
