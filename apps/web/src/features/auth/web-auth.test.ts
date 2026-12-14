// Spec: agent-os/specs/2026-12-14-2205-web-login (Log in page, Owners only). The feature door
// with config from a fake /config.json and the real adapter on a stubbed fetch.
import type { PhoneE164 } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  CODE,
  CONFIGURED,
  loadPage,
  OWNER,
  stubBrowser,
  TECH,
  tokenWith,
} from "../../../test/auth.fake";

const PHONE = "+15552140198" as PhoneE164;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("web auth", () => {
  it("Given no Supabase url or key in /config.json, when the person asks for a code, then it fails closed with the retry message", async () => {
    const { fetch } = stubBrowser();
    const { auth } = await loadPage({ EXPO_PUBLIC_API_URL: API_URL });
    const { askForCode } = await import("./log-in-steps");

    const next = await askForCode(auth.getWebAuth().authClient, "5552140198", new Date());

    expect(next).toEqual({ step: "phone", error: "logIn.phone.failed" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("Given no one signed in, when any web page opens, then the log in page shows", async () => {
    stubBrowser();
    const { auth } = await loadPage(CONFIGURED);
    const { sessionStore } = auth.getWebAuth();

    const whileLoading = auth.pageFor(sessionStore.state());
    await sessionStore.start();

    expect(whileLoading).toBe("loading");
    expect(auth.pageFor(sessionStore.state())).toBe("log_in");
  });

  it("Given a signed-in person with job.view_all in a business, when the code is accepted, then they see the web home page, not the log in page", async () => {
    stubBrowser({ businesses: OWNER });
    const { auth } = await loadPage(CONFIGURED);
    const { authClient, sessionStore } = auth.getWebAuth();
    await sessionStore.start();

    await authClient.verifyCode(PHONE, CODE);

    await vi.waitFor(() => expect(auth.pageFor(sessionStore.state())).toBe("owner"));
  });

  it("Given a signed-in person without job.view_all in any business (a tech), when the web opens, then they see use the phone app and no owner page", async () => {
    stubBrowser({ businesses: TECH });
    const { auth } = await loadPage(CONFIGURED);
    const { authClient, sessionStore } = auth.getWebAuth();
    await sessionStore.start();

    await authClient.verifyCode(PHONE, CODE);

    await vi.waitFor(() => expect(auth.pageFor(sessionStore.state())).toBe("use_phone_app"));
  });

  it("Given a signed-in person with no business or a token that can't be read, when the web opens, then they see use the phone app", async () => {
    stubBrowser();
    const { auth } = await loadPage(CONFIGURED);
    const signedIn = (accessToken: string) =>
      ({ status: "signed_in", session: { accessToken, userId: "user-1" } }) as const;

    const pages = [auth.pageFor(signedIn(tokenWith({}))), auth.pageFor(signedIn("not-a-token"))];

    expect(pages).toEqual(["use_phone_app", "use_phone_app"]);
  });

  it('Given the "use the phone app" page, when the person taps "Log out", then the session is cleared and the log in page shows', async () => {
    const { tab } = stubBrowser({ businesses: TECH });
    const { auth } = await loadPage(CONFIGURED);
    const { authClient, sessionStore } = auth.getWebAuth();
    await sessionStore.start();
    await authClient.verifyCode(PHONE, CODE);
    await vi.waitFor(() => expect(auth.pageFor(sessionStore.state())).toBe("use_phone_app"));

    await auth.logOut();

    expect(auth.pageFor(sessionStore.state())).toBe("log_in");
    expect(tab.length).toBe(0);
  });
});
