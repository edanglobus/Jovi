// B275 acceptance: business setup step 1 for a signed-in person with no business, in a real DOM
// with the real Supabase adapter and the web API client on a stubbed fetch (no network).
// Spec: agent-os/specs/2026-12-19-0905-web-create-account (Setup page, Text and styles)
// Design: design/web/new-business-setup-team-and-roles/setup-business-details-step-1.png
import { isUuidV7, type PhoneE164 } from "@jovi/shared";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CODE,
  CONFIGURED,
  loadPage,
  type SetupAnswers,
  STAY_LOGGED_IN,
  stubBrowser,
  type WebSessionAnswer,
  type WebSessionAnswers,
} from "../../../test/auth.fake";
import { en } from "../../i18n/en";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LOGIN_PHONE = "+15552140198" as PhoneE164;
const BUSINESS_NAME = "Lopez Lock & Key";
const BUSINESS_PHONE = "(555) 300-1234";
const BUSINESS_E164 = "+15553001234";
const ZONE = "America/Chicago";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const BUSINESS_PATH = /^\/v1\/businesses\/[^/]+$/;
const REFRESH = "POST /auth/v1/token?grant_type=refresh_token";
const RETRY = /try again/i;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  browserZone(ZONE);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const realResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;

/** The zone the browser's Intl says it is in (undefined: none). */
function browserZone(zone: string | undefined) {
  const real = realResolvedOptions;
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
    this: Intl.DateTimeFormat,
  ) {
    return { ...real.call(this), timeZone: zone as string };
  });
}

function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function field(labelText: string): HTMLInputElement | null {
  const label = [...host.querySelectorAll("label")].find(
    (each) => each.textContent?.trim() === labelText,
  );
  if (!label) return null;
  const id = label.getAttribute("for");
  return id
    ? host.querySelector<HTMLInputElement>(`#${CSS.escape(id)}`)
    : label.querySelector("input");
}

const button = (label: string) =>
  [...host.querySelectorAll<HTMLButtonElement>("button")].find(
    (each) => each.textContent?.trim() === label,
  );

const alertText = () =>
  [...host.querySelectorAll('[role="alert"]')].map((each) => each.textContent?.trim()).join(" ");
const text = () => host.textContent ?? "";

async function fill(labelText: string, value: string) {
  const input = field(labelText);
  if (!input) throw new Error(`No "${labelText}" field on the page`);
  await act(async () => type(input, value));
}

async function pressContinue() {
  const target = button("Continue");
  if (!target) throw new Error('No "Continue" button on the page');
  await act(async () => {
    if (target.type === "submit" && target.form) target.form.requestSubmit(target);
    else target.click();
  });
}

interface OpenOptions {
  setup?: SetupAnswers;
  supabaseRefresh?: WebSessionAnswer | WebSessionAnswer[];
  duringApiCall?: () => Promise<void>;
}

/** Signed in with no business yet (just signed up), on the setup page. */
async function openSetUp(options: OpenOptions = {}) {
  const browser = stubBrowser({
    businesses: {},
    setup: options.setup,
    supabaseRefresh: options.supabaseRefresh,
    // Only API calls wait here; the sign in below goes to Supabase.
    duringApiCall: options.duringApiCall,
  });
  const { auth } = await loadPage(CONFIGURED);
  const { authClient, sessionStore } = auth.getWebAuth();
  await act(async () => {
    await sessionStore.start();
    await authClient.verifyCode(LOGIN_PHONE, CODE);
  });
  // A variable path, so a missing feature fails each test, not the whole file at load.
  const door = "./index";
  const setup = (await import(/* @vite-ignore */ door)) as typeof import("./index");
  act(() => root.render(<setup.SetUpBusinessPage />));
  const page = () => auth.pageFor(sessionStore.state());
  const creates = () => browser.apiCallsTo("POST", "/v1/businesses");
  const updates = () => browser.apiCallsTo("PATCH", BUSINESS_PATH);
  return { ...browser, auth, page, creates, updates };
}

async function fillGood() {
  await fill("Business name", BUSINESS_NAME);
  await fill("Business phone", BUSINESS_PHONE);
}

describe("setup page (B275)", () => {
  it('Given the setup page, when it shows, then it has the logo, "Tell us about your business", the subtitle, "Business name", "Business phone" and "Continue", and no service area field', async () => {
    await openSetUp();

    const labels = [...host.querySelectorAll("label")].map((each) => each.textContent?.trim());

    expect(text()).toContain(en["app.name"]);
    expect(host.querySelector("h1")?.textContent).toBe("Tell us about your business");
    expect(text()).toContain("Used on emails and receipts your customers get.");
    expect(field("Business name")).not.toBeNull();
    expect(field("Business phone")).not.toBeNull();
    expect(button("Continue")).toBeDefined();
    expect(labels).toEqual(["Business name", "Business phone"]);
    expect(text()).not.toMatch(/service area/i);
    expect(host.querySelectorAll('select, input[type="radio"]')).toHaveLength(0);
  });

  it.each([
    ["an empty business name", "", BUSINESS_PHONE, /name/i],
    ["a name over 80 characters", "x".repeat(81), BUSINESS_PHONE, /80/],
    ["a bad business phone", BUSINESS_NAME, "123", /phone/i],
    ["an empty business phone", BUSINESS_NAME, "", /phone/i],
  ])(
    'Given %s, when "Continue" is pressed, then the lines show and no API call is made',
    async (_case, name, phone, line) => {
      const { creates, updates } = await openSetUp();
      await fill("Business name", name);
      await fill("Business phone", phone);

      await pressContinue();

      expect(alertText()).toMatch(line);
      expect(creates()).toEqual([]);
      expect(updates()).toEqual([]);
    },
  );

  it('Given good fields, when "Continue" is pressed, then `POST /v1/businesses` gets a uuid id, the name, the browser\'s time zone, trade pack `locksmith` and no other choice, then the session is refreshed, then `PATCH /v1/businesses/{id}` gets the phone, and then the web home shows', async () => {
    const { creates, updates, callOrder, page, auth } = await openSetUp();
    await fillGood();

    await pressContinue();

    await vi.waitFor(() => expect(updates()).toHaveLength(1));
    const [create] = creates();
    const id = String(create?.body.id);
    expect(creates()).toHaveLength(1);
    expect(create?.body).toEqual({
      id: expect.stringMatching(UUID),
      name: BUSINESS_NAME,
      timeZone: ZONE,
      tradePack: "locksmith",
      defaultTechPercent: 35,
    });
    const order = callOrder();
    const postAt = order.indexOf("POST /v1/businesses");
    const refreshAt = order.lastIndexOf(REFRESH);
    const patchAt = order.indexOf(`PATCH /v1/businesses/${id}`);
    expect(postAt).toBeGreaterThanOrEqual(0);
    expect(refreshAt).toBeGreaterThan(postAt);
    expect(patchAt).toBeGreaterThan(refreshAt);
    expect(updates()[0]).toEqual({
      path: `/v1/businesses/${id}`,
      token: expect.any(String),
      body: { phone: BUSINESS_E164 },
    });
    expect(updates()[0]?.token).not.toBe(creates()[0]?.token);
    await vi.waitFor(() => expect(page()).toBe("owner"));
    expect(await auth.getWebAuth().sessionStore.accessToken()).toBe(updates()[0]?.token);
  });

  it('Given good fields, when "Continue" is pressed, then `POST /v1/businesses` sends `defaultTechPercent` 35, the default tech split (product-spec F18)', async () => {
    const { creates } = await openSetUp();
    await fillGood();

    await pressContinue();

    await vi.waitFor(() => expect(creates()).toHaveLength(1));
    expect(creates()[0]?.body.defaultTechPercent).toBe(35);
  });

  it.each([
    ["no zone", undefined],
    ["an offset, not a named zone", "+05:00"],
  ])(
    'Given the browser gives no named time zone (%s), when "Continue" is pressed, then the retry line shows and no API call is made',
    async (_case, zone) => {
      const { creates, updates } = await openSetUp();
      browserZone(zone);
      await fillGood();

      await pressContinue();

      await vi.waitFor(() => expect(alertText()).toMatch(RETRY));
      expect(creates()).toEqual([]);
      expect(updates()).toEqual([]);
    },
  );

  it("Given `POST /v1/businesses` answers `business_limit_reached`, when it shows, then a line says the account already has the most businesses", async () => {
    const { updates, page } = await openSetUp({
      setup: { create: { status: 409, code: "business_limit_reached" } },
    });
    await fillGood();

    await pressContinue();

    await vi.waitFor(() =>
      expect(alertText()).toMatch(/most businesses|business limit|5 businesses/i),
    );
    expect(alertText()).not.toMatch(RETRY);
    expect(updates()).toEqual([]);
    expect(page()).toBe("set_up");
  });

  it.each([
    ["answers 503", { setup: { create: { status: 503, code: "database_busy" } } }],
    ["answers a 400", { setup: { create: { status: 400, code: "validation_failed" } } }],
    ["fails on the network", { setup: { create: "network" } }],
  ] as [string, OpenOptions][])(
    'Given `POST /v1/businesses` %s, when "Continue" is pressed, then the retry line shows and the page stays',
    async (_case, options) => {
      const { updates, page } = await openSetUp(options);
      await fillGood();

      await pressContinue();

      await vi.waitFor(() => expect(alertText()).toMatch(RETRY));
      expect(button("Continue")).toBeDefined();
      expect(field("Business name")?.value).toBe(BUSINESS_NAME);
      expect(updates()).toEqual([]);
      expect(page()).toBe("set_up");
    },
  );

  it('Given the refresh fails, when "Continue" is pressed, then the retry line shows and the page stays', async () => {
    const { updates, creates } = await openSetUp({ supabaseRefresh: 503 });
    await fillGood();
    // supabase-js retries a 503 refresh with back off for up to 30 s: run that clock fast.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });

    await pressContinue();
    for (let second = 0; second < 40 && !RETRY.test(alertText()); second += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
    }

    expect(alertText()).toMatch(RETRY);
    expect(creates()).toHaveLength(1);
    expect(updates()).toEqual([]);
    expect(button("Continue")).toBeDefined();
  });

  it('Given the business was made but `PATCH` failed, when "Continue" is pressed again, then `POST /v1/businesses` is sent with the same id and the phone is sent again', async () => {
    const { creates, updates, page } = await openSetUp({
      setup: { update: [{ status: 503, code: "database_busy" }, { status: 200 }] },
    });
    await fillGood();
    await pressContinue();
    await vi.waitFor(() => expect(alertText()).toMatch(RETRY));

    await pressContinue();

    await vi.waitFor(() => expect(updates()).toHaveLength(2));
    const ids = creates().map((call) => call.body.id);
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
    expect(updates().map((call) => call.body)).toEqual([
      { phone: BUSINESS_E164 },
      { phone: BUSINESS_E164 },
    ]);
    expect(updates()[1]?.path).toBe(`/v1/businesses/${ids[0]}`);
    await vi.waitFor(() => expect(page()).toBe("owner"));
  });

  it('Given a setup is being saved, when "Continue" is pressed again, then no second call is made', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { creates, updates } = await openSetUp({ duringApiCall: () => held });
    await fillGood();

    await pressContinue();
    const form = host.querySelector<HTMLFormElement>("form");
    await act(async () => form?.requestSubmit());
    await act(async () => button("Continue")?.click());
    release();

    await vi.waitFor(() => expect(updates()).toHaveLength(1));
    expect(creates()).toHaveLength(1);
  });
});

interface GateOptions {
  setup?: SetupAnswers;
  /** Signed in with "Stay logged in": the API's cookie owns the refresh (B277). */
  webSession?: WebSessionAnswers;
}

const HOME = "Owner home";

/**
 * Signed in with no business, at "/" under the real AuthGate (as the root route wires it), so
 * the page shown is the one the gate picks from the token and the setup hold.
 */
async function openUnderGate(options: GateOptions = {}) {
  const remember = options.webSession !== undefined;
  const browser = stubBrowser({
    businesses: {},
    setup: options.setup,
    webSession: options.webSession,
  });
  const { auth } = await loadPage(remember ? STAY_LOGGED_IN : CONFIGURED);
  const { authClient, sessionStore } = auth.getWebAuth();
  await act(async () => {
    await sessionStore.start();
    await authClient.verifyCode(LOGIN_PHONE, CODE, { remember });
  });
  const door = "./index";
  const setup = (await import(/* @vite-ignore */ door)) as typeof import("./index");
  const rootRoute = createRootRoute({
    component: () => (
      <auth.AuthGate setUp={<setup.SetUpBusinessPage />}>
        <Outlet />
      </auth.AuthGate>
    ),
  });
  const home = createRoute({ getParentRoute: () => rootRoute, path: "/", component: () => HOME });
  const router = createRouter({
    routeTree: rootRoute.addChildren([home]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await act(async () => root.render(<RouterProvider router={router} />));
  await vi.waitFor(() => expect(button("Continue")).toBeDefined());
  const creates = () => browser.apiCallsTo("POST", "/v1/businesses");
  const updates = () => browser.apiCallsTo("PATCH", BUSINESS_PATH);
  const page = () => auth.pageFor(sessionStore.state());
  return { ...browser, page, creates, updates };
}

describe("setup page under the gate (B275)", () => {
  it('Given the business was made but `PATCH` failed, when the token already holds the business, then the setup page stays, and "Continue" again sends the same id and the phone, then the web home shows', async () => {
    const { creates, updates, page } = await openUnderGate({
      setup: { update: [{ status: 503, code: "database_busy" }, { status: 200 }] },
    });
    await fillGood();
    await pressContinue();
    await vi.waitFor(() => expect(alertText()).toMatch(RETRY));

    expect(page()).toBe("owner");
    expect(text()).not.toContain(HOME);
    expect(button("Continue")).toBeDefined();
    expect(field("Business name")?.value).toBe(BUSINESS_NAME);

    await pressContinue();

    await vi.waitFor(() => expect(text()).toContain(HOME));
    const ids = creates().map((call) => call.body.id);
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
    expect(updates().map((call) => call.body)).toEqual([
      { phone: BUSINESS_E164 },
      { phone: BUSINESS_E164 },
    ]);
  });

  it('Given a remembered session whose refresh failed after the business was made, when a later timed refresh puts the business in the token, then the setup page stays, and "Continue" again saves the phone, then the web home shows', async () => {
    // Refresh answers: page open (no cookie yet), the setup's refresh, then every later one.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { creates, updates, page } = await openUnderGate({
      webSession: { refresh: [422, 503, 200] },
    });
    await fillGood();
    await pressContinue();
    await vi.waitFor(() => expect(alertText()).toMatch(RETRY));
    expect(updates()).toEqual([]);

    // The remembered session's own refresh, a minute before the token ends.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3600 * 1000);
    });

    expect(page()).toBe("owner");
    expect(text()).not.toContain(HOME);
    expect(button("Continue")).toBeDefined();

    await pressContinue();

    await vi.waitFor(() => expect(text()).toContain(HOME));
    const ids = creates().map((call) => call.body.id);
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
    expect(updates().map((call) => call.body)).toEqual([{ phone: BUSINESS_E164 }]);
  });
});

describe("text and styles (B275)", () => {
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

  function wordsOnPage(): string[] {
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    const words: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const word = node.textContent?.trim();
      if (word) words.push(word);
    }
    for (const element of host.querySelectorAll("[placeholder], [aria-label], [title], [alt]")) {
      for (const name of ["placeholder", "aria-label", "title", "alt"]) {
        const value = element.getAttribute(name)?.trim();
        if (value) words.push(value);
      }
    }
    return words;
  }

  function rawColorsOnPage(): string[] {
    const colorName = /color|background|border|outline|fill|stroke|shadow/i;
    return [...host.querySelectorAll<HTMLElement>("[style]")].flatMap((element) =>
      Array.from({ length: element.style.length }, (_, index) => element.style.item(index))
        .filter((name) => colorName.test(name))
        .map((name) => `${name}: ${element.style.getPropertyValue(name)}`)
        .filter((declaration) =>
          /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(|\b(?:white|black|red|green|blue|gray|grey)\b/i.test(
            declaration.replace(/var\([^)]*\)/g, ""),
          ),
        ),
    );
  }

  it("Given the setup page, then every word comes from `t()` and every color from a `tokens.css` variable", async () => {
    await openSetUp();
    const emptyWords = wordsOnPage();
    const colors = rawColorsOnPage();
    await pressContinue();
    const lineWords = wordsOnPage();
    colors.push(...rawColorsOnPage());

    const leftovers = [...emptyWords, ...lineWords].filter(
      (word) => !known.some((re) => re.test(word)),
    );

    expect(emptyWords).toContain("Tell us about your business");
    expect(leftovers).toEqual([]);
    expect(colors).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-19-1200-web-uuidv7-ids (Setup)
describe("UUIDv7 business id (B287)", () => {
  it('Given good fields, when "Continue" is pressed, then `POST /v1/businesses` gets an id that is a UUIDv7', async () => {
    const { creates, updates } = await openSetUp();
    await fillGood();

    await pressContinue();

    await vi.waitFor(() => expect(updates()).toHaveLength(1));
    const id = String(creates()[0]?.body.id);
    expect(isUuidV7(id)).toBe(true);
  });

  it('Given the business was made but `PATCH` failed, when "Continue" is pressed again, then the same UUIDv7 id is sent', async () => {
    const { creates, updates } = await openSetUp({
      setup: { update: [{ status: 503, code: "database_busy" }, { status: 200 }] },
    });
    await fillGood();
    await pressContinue();
    await vi.waitFor(() => expect(alertText()).toMatch(RETRY));

    await pressContinue();

    await vi.waitFor(() => expect(updates()).toHaveLength(2));
    const ids = creates().map((call) => String(call.body.id));
    expect(ids[1]).toBe(ids[0]);
    expect(isUuidV7(ids[0] ?? "")).toBe(true);
  });
});
