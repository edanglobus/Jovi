// The page an invite link opens (B478), in a real DOM.
// Spec: agent-os/specs/2026-12-22-2345-invite-channels/acceptance.md (Join page)
// The day's zone (B695): agent-os/specs/2026-12-26-0131-join-time-zone
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API_URL } from "../../../../test/auth.fake";
import { loadConfig } from "../../../config";
import { JoinPage } from "./join-page";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TOKEN = "k7Qx9_abc-123k7Qx9_abc-123k7Qx9_abc-123abcd";
const STORES = {
  EXPO_PUBLIC_APP_STORE_URL: "https://apps.apple.com/app/id1",
  EXPO_PUBLIC_PLAY_STORE_URL: "https://play.google.com/store/apps/details?id=x",
};
const LIVE = {
  invite: {
    businessName: "Bright Home Services",
    invitedName: "Luis Ortega",
    // Midday UTC: Dec 29 in every US time zone.
    expiresAt: "2026-12-29T18:00:00.000Z",
  },
};

let host: HTMLElement;
let root: Root;
let calls: { url: string; init: RequestInit | undefined }[];

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  calls = [];
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.location.hash = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

async function open(
  answer: () => Response,
  { hash = `#t=${TOKEN}`, stores = {} }: { hash?: string; stores?: Record<string, string> } = {},
) {
  await loadConfig(async () =>
    json(200, { EXPO_PUBLIC_APP_ENV: "dev", EXPO_PUBLIC_API_URL: API_URL, ...stores }),
  );
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return answer();
  });
  window.location.hash = hash;
  await act(async () => root.render(<JoinPage />));
}

/** The zone of the browser the page opens in. */
function browserIn(zone: string) {
  vi.stubEnv("TZ", zone);
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
}

const text = () => host.textContent ?? "";
const linkTo = (name: string) =>
  [...host.querySelectorAll("a")].find((a) => a.textContent === name)?.getAttribute("href");

describe("join page", () => {
  it("Given a live link, when it opens in a browser, then it names the business and the invited person, and Open the app opens `jovi://join` with the same token", async () => {
    await open(() => json(200, LIVE));

    expect(host.querySelector("h1")?.textContent).toBe("Join Bright Home Services");
    expect(text()).toContain("Hi Luis, you’re invited as a tech.");
    expect(text()).toContain("This link works once, until Dec 29.");
    // For a phone that can’t open the app from here (2026-12-25-1950-invite-link-opens).
    expect(text()).toContain("then Join a team, and paste this link.");
    expect(linkTo("Open the app")).toBe(`jovi://join#t=${TOKEN}`);
  });

  it("Given a used, expired, replaced or canceled link, or one with no token, when it opens, then it says the link no longer works and to ask the owner for a new one", async () => {
    const dead = () => json(404, { error: { code: "invite_not_found", message: "No" } });
    await open(dead);
    const used = text();
    act(() => root.unmount());
    root = createRoot(host);
    calls = [];
    await open(dead, { hash: "" });

    for (const words of [used, text()]) {
      expect(words).toContain("This invite link no longer works");
      expect(words).toContain("Ask the owner for a new one.");
    }
    expect(calls).toEqual([]);
    expect(linkTo("Open the app")).toBeUndefined();
  });

  it("Given the page loads, when requests are made, then the token is in a request body only, and no login goes with it", async () => {
    await open(() => json(200, LIVE));

    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.url).toBe(`${API_URL}/auth/invites/preview`);
    expect(call?.init?.body).toBe(JSON.stringify({ token: TOKEN }));
    expect(JSON.stringify(call?.init?.headers)).not.toMatch(
      new RegExp(`${TOKEN}|authorization`, "i"),
    );
  });

  it("Given no store addresses in config, when the page shows, then there are no store buttons; given both, then each opens its store", async () => {
    await open(() => json(200, LIVE));
    const without = [linkTo("App Store"), linkTo("Google Play")];
    const words = text();
    act(() => root.unmount());
    root = createRoot(host);
    await open(() => json(200, LIVE), { stores: STORES });

    expect(without).toEqual([undefined, undefined]);
    expect(words).toContain("Ask the owner who invited you for the app.");
    expect([linkTo("App Store"), linkTo("Google Play")]).toEqual(Object.values(STORES));
  });

  it("Given the API can't be reached, when the page opens, then it says so and Try again reads the invite", async () => {
    let isDown = true;
    await open(() => {
      if (isDown) throw new TypeError("fetch failed");
      return json(200, LIVE);
    });
    const failed = text();
    isDown = false;

    await act(async () => host.querySelector("button")?.click());

    expect(failed).toContain("The invite didn’t open");
    expect(text()).toContain("Join Bright Home Services");
  });

  it("Given a cut-off token, or too many tries, when the page opens, then each gets its own words", async () => {
    const answer = (status: number, code: string) => () =>
      json(status, { error: { code, message: "No" } });
    await open(answer(400, "validation_failed"), { hash: "#t=k7" });
    const cutOff = text();
    act(() => root.unmount());
    root = createRoot(host);
    await open(answer(429, "rate_limited"));

    expect(cutOff).toContain("This invite link no longer works");
    expect(text()).toContain("Wait a few minutes, then try again.");
  });

  it("Given a dead link's page, when a new link opens in the same tab, then that invite is read", async () => {
    await open(() => json(200, LIVE), { hash: "" });

    await act(async () => {
      window.location.hash = `#t=${TOKEN}`;
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });

    expect(text()).toContain("Join Bright Home Services");
  });

  // 11 PM on Dec 29 in Honolulu: already Dec 30 in Los Angeles and in Tokyo.
  it.each(["Asia/Tokyo", "America/Los_Angeles"])(
    'Given a link that ends at 11 PM on December 29 in the business\'s zone, when it opens in a browser in Tokyo or Los Angeles, then it reads "This link works once, until Dec 29." (%s)',
    async (zone) => {
      browserIn(zone);
      const invite = {
        ...LIVE.invite,
        expiresAt: "2026-12-30T09:00:00.000Z",
        timeZone: "Pacific/Honolulu",
      };

      await open(() => json(200, { invite }));

      expect(text()).toContain("This link works once, until Dec 29.");
    },
  );

  it("Given an invite answer with no time zone, when the page opens, then the day shows in the browser's zone and the rest of the page stays", async () => {
    browserIn("Asia/Tokyo");
    const invite = { ...LIVE.invite, expiresAt: "2026-12-30T09:00:00.000Z" };

    await open(() => json(200, { invite }));

    expect(text()).toContain("This link works once, until Dec 30.");
    expect(host.querySelector("h1")?.textContent).toBe("Join Bright Home Services");
    expect(text()).toContain("Hi Luis, you’re invited as a tech.");
    expect(linkTo("Open the app")).toBe(`jovi://join#t=${TOKEN}`);
  });
});
