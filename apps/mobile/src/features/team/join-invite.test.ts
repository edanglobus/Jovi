// Spec: agent-os/specs/2026-12-21-0300-invite-a-tech-phone (B38), acceptance.md "Invitation
// screen and Join sheet". Design 210:9005 (Invitation, not signed in) and 102:2947 (Join sheet).
// Screens are thin; what they show and send is decided in join-invite.ts (plain TS). Assumed door:
//   readInvitation({ call, token }): previewInvite -> InvitationLoad
//     { status: "loaded", businessName } | { status: "gone" } | { status: "offline" } | { status: "failed" }
//   invitationView(load): Invitation screen words; loaded: title, card, logIn, createAccount
//   startSignIn(store, token, way: "log_in" | "create_account"): keeps the token, -> { href }
//   afterSignIn(store): the Join sheet to open -> { token } | null
//   joinSheetView({ businessName, otherBusinesses }): title, rows [{ label, value }], join, notNow
//   joinBusiness({ mine: [], phone: "", call, refreshSession, token }): joinInvite, then the session refresh ->
//     { kind: "joined", business, href } | { kind: "gone" | "offline" | "failed", text }
//   notNow(store): closes the sheet; sends nothing
//   createInviteTokenStore(): { keep(token), peek(), take(), clear() }, memory only
import type { ApiResult } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  afterSignIn,
  createInviteTokenStore,
  invitationView,
  inviteTokens,
  joinBusiness,
  joinSheetView,
  notNow,
  readInvitation,
  startSignIn,
} from "./join-invite";

// The app has no @types/node (React Native types only), so type just the fs calls we use.
interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL): string[];
}
const nodeProcess = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process;
const fs = nodeProcess.getBuiltinModule("node:fs") as Fs;
const teamFolder = new URL("./", import.meta.url);

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const TOKEN = "k7Qx9_abc-123k7Qx9_abc-123k7Qx9_abc-123abcd";
const GONE_TEXT = "This invite link no longer works. Ask the owner for a new one.";

type Answer = ApiResult<unknown>;
const ok = (value: unknown): Answer => ({ ok: true, value });
const failure = (code: string, status?: number): Answer => ({
  ok: false,
  error: { code, message: code },
  ...(status === undefined ? {} : { status }),
});

/** Stands in for api.call: answers by route id and keeps what was sent, in order. */
function fakeCall(answers: Record<string, Answer>, log: string[] = []) {
  const sent: { routeId: string; input: unknown }[] = [];
  const call = async (route: { id: string }, input: unknown) => {
    sent.push({ routeId: route.id, input });
    log.push(route.id);
    return answers[route.id] ?? failure("internal_error", 500);
  };
  return { call: call as never, sent };
}

const preview = ok({ invite: { businessName: "Key Pro", invitedName: "Tia" } });
const keyPro = {
  id: BUSINESS,
  name: "Key Pro",
  timeZone: "America/New_York",
  defaultTechPercent: 35,
};

const words = (value: unknown) => JSON.stringify(value);

describe("Invitation screen", () => {
  it("Given a person not logged in opens an invite link, when the Invitation screen shows, then it names the business, has no inviter name or percent, and offers log in and create account", async () => {
    const { call, sent } = fakeCall({ previewInvite: preview });

    const load = await readInvitation({ call, token: TOKEN });
    const view = invitationView(load);

    expect(sent).toEqual([{ routeId: "previewInvite", input: { body: { token: TOKEN } } }]);
    expect(load).toEqual({ status: "loaded", businessName: "Key Pro" });
    expect(words(view)).toContain("Join Key Pro");
    expect("logIn" in view && view.logIn).toBeTruthy();
    expect("createAccount" in view && view.createAccount).toBeTruthy();
    expect(words(view)).not.toMatch(/%|added you|share/i);
  });

  it("Given a person not logged in on the Invitation screen, when they log in or create an account, then the Join sheet opens for the same token", () => {
    const viaLogIn = createInviteTokenStore();
    const viaCreate = createInviteTokenStore();

    const logIn = startSignIn(viaLogIn, TOKEN, "log_in");
    const create = startSignIn(viaCreate, TOKEN, "create_account");

    expect(logIn.href).not.toBe(create.href);
    expect(afterSignIn(viaLogIn)).toEqual({ token: TOKEN });
    expect(afterSignIn(viaCreate)).toEqual({ token: TOKEN });
    // Opened once: a second sign in later does not open it again.
    expect(afterSignIn(viaLogIn)).toBeNull();
  });

  it("Given a link whose preview or join answers 404 `invite_not_found` or 409 `invite_expired`, when the screen shows, then it says the link no longer works and to ask the owner for a new one", async () => {
    const previewGone = fakeCall({ previewInvite: failure("invite_not_found", 404) });
    const joinGone = fakeCall({ joinInvite: failure("invite_not_found", 404) });
    const joinExpired = fakeCall({ joinInvite: failure("invite_expired", 409) });
    const refreshSession = async () => undefined;

    const load = await readInvitation({ call: previewGone.call, token: TOKEN });
    const notFound = await joinBusiness({
      mine: [],
      phone: "",
      call: joinGone.call,
      refreshSession,
      token: TOKEN,
    });
    const expired = await joinBusiness({
      mine: [],
      phone: "",
      call: joinExpired.call,
      refreshSession,
      token: TOKEN,
    });

    expect(load).toEqual({ status: "gone" });
    expect(words(invitationView(load))).toContain(GONE_TEXT);
    expect(notFound).toEqual({ kind: "gone", text: GONE_TEXT });
    expect(expired).toEqual({ kind: "gone", text: GONE_TEXT });
  });

  it("Given the phone is offline, when the Invitation screen opens, then it shows the offline state and nothing is joined", async () => {
    const { call, sent } = fakeCall({ previewInvite: failure("service_unavailable") });

    const load = await readInvitation({ call, token: TOKEN });
    const view = invitationView(load);

    expect(load).toEqual({ status: "offline" });
    expect(words(view)).toMatch(/offline|no connection|internet/i);
    expect(sent.map((s) => s.routeId)).not.toContain("joinInvite");
  });
});

describe("Join sheet", () => {
  it('Given a signed-in person opens an invite link, when the Join sheet shows, then it names the business, Role Tech, and "Already in" with their other businesses only when they have any; no inviter name or share', () => {
    const withOthers = joinSheetView({ businessName: "Key Pro", otherBusinesses: ["Lock Co"] });
    const first = joinSheetView({ businessName: "Key Pro", otherBusinesses: [] });

    expect(withOthers.title).toBe("Join Key Pro?");
    expect(withOthers.rows).toEqual([
      { label: "Role", value: "Tech" },
      { label: "Already in", value: "Lock Co" },
    ]);
    expect(first.rows).toEqual([{ label: "Role", value: "Tech" }]);
    expect(withOthers.body).toContain("You keep your other businesses");
    expect(first.body).toBe("The jobs they send you show on Today.");
    expect(words(withOthers)).not.toMatch(/%|added you|your share/i);
  });

  it("Given the Join sheet, when Join this business is tapped and the API answers, then the session is refreshed and Today shows the new business", async () => {
    const log: string[] = [];
    const { call, sent } = fakeCall({ joinInvite: ok({ business: keyPro }) }, log);
    const refreshSession = async () => {
      log.push("refreshSession");
    };

    const outcome = await joinBusiness({ mine: [], phone: "", call, refreshSession, token: TOKEN });

    expect(sent).toEqual([{ routeId: "joinInvite", input: { body: { token: TOKEN } } }]);
    expect(log).toEqual(["joinInvite", "refreshSession"]);
    expect(outcome).toEqual({ kind: "joined", business: keyPro, href: "/" });
  });

  // Spec: agent-os/specs/2027-01-01-2030-qa-new-look (B992)
  it("Given an invite kept through log in, when the join is done, then it is gone before the session is read again, so the next page doesn't ask one more time", async () => {
    inviteTokens.keep(TOKEN);
    const { call } = fakeCall({ joinInvite: ok({ business: keyPro }) });
    let kept: string | null = TOKEN;
    const refreshSession = async () => {
      kept = inviteTokens.peek();
    };

    await joinBusiness({ mine: [], phone: "", call, refreshSession, token: TOKEN });

    expect(kept).toBeNull();
  });

  // agent-os/specs/2026-12-26-1615-phone-any-country
  it("Given the person's own phone, then it goes with the join; a bad one is said and nothing is sent", async () => {
    const { call, sent } = fakeCall({ joinInvite: ok({ business: keyPro }) });
    const join = (phone: string) =>
      joinBusiness({ mine: [], phone, call, refreshSession: async () => undefined, token: TOKEN });

    expect(await join("050")).toEqual({
      kind: "phone",
      text: "Check the phone number and its country",
    });
    expect(sent).toEqual([]);
    await join("+972 050-123-4567");
    expect(sent.map(({ input }) => input)).toEqual([
      { body: { token: TOKEN, phone: "+972501234567" } },
    ]);
  });

  it("Given a join with no answer, then the sheet says it can't tell if the person joined, and the session is not refreshed", async () => {
    const { call } = fakeCall({ joinInvite: failure("service_unavailable") });
    let refreshes = 0;
    const refreshSession = async () => {
      refreshes += 1;
    };

    const outcome = await joinBusiness({ mine: [], phone: "", call, refreshSession, token: TOKEN });

    expect(outcome).toEqual({
      kind: "offline",
      text: "No connection, so we can't tell if you joined. Try again when you're back online.",
    });
    expect(refreshes).toBe(0);
  });

  it("Given the Join sheet, when the person taps Not now, then no join is sent and the invite stays open", () => {
    const store = createInviteTokenStore();
    store.keep(TOKEN);
    const { sent } = fakeCall({});

    notNow(store);

    expect(sent).toEqual([]);
    expect(store.peek()).toBeNull();
  });
});

describe("Invite token", () => {
  it("Given an invite token, when the app keeps it during log in, then it is in memory only and never written to device storage or logs", () => {
    const store = createInviteTokenStore();
    // Every file the token passes through: the feature root, its hooks, components and screens,
    // and the join route.
    const sources = ["", "hooks/", "components/", "screens/"].flatMap((folder) =>
      fs
        .readdirSync(new URL(folder, teamFolder))
        .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
        .map((name) => `${folder}${name}`),
    );
    sources.push("../../app/join.tsx");
    const tokenFiles = sources.map((name) => fs.readFileSync(new URL(name, teamFolder), "utf8"));

    store.keep(TOKEN);
    const kept = store.peek();
    const fresh = createInviteTokenStore().peek();

    expect(kept).toBe(TOKEN);
    expect(fresh).toBeNull();
    expect(sources).toEqual(
      expect.arrayContaining([
        "join-invite.ts",
        "hooks/use-join-invite.ts",
        "components/PendingJoin.tsx",
        "components/JoinSheet.tsx",
        "screens/InvitationScreen.tsx",
      ]),
    );
    for (const text of tokenFiles) {
      expect(text).not.toMatch(/deviceStorage|SecureStore|AsyncStorage|localStorage/);
      expect(text).not.toMatch(/console\.|logger|captureException|reportError/);
    }
  });
});
