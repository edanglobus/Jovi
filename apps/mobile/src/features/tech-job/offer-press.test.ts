// Spec: agent-os/specs/2026-12-22-1130-offer-push-buttons (B361): a press waits in memory, the
// offer screen takes it and sends the same Accept or Pass as its own buttons. Plain TS with the
// real API client over a fake fetch; `router` stands in for expo-router.
// Spec: agent-os/specs/2026-12-23-0037-offer-answer-retry (B395): a 403 refreshes the session and
// sends the same answer once more.
// Spec: agent-os/specs/2026-12-23-0940-offer-read-again (B513): the offer's own read does so too,
// and a 404 counts when the token does not list the offer's business yet.
import {
  type AuthSession,
  acceptOffer,
  codeOf,
  createApiClient,
  createSessionStore,
  getOffer,
  onPersonLeaves,
  unconfiguredAuthClient,
  valueOrThrow,
} from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorMessage, t } from "../../i18n";
import { offerCard, offlineText } from "./offer";
import { jobRoute, offerRoute } from "./routes";
import { screenState } from "./screen-state";

// Loaded per test, so each test fails on its own while the module is missing.
const load = () => import("./offer-press");

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const TOKEN = "ann-access-token";
const NEW_TOKEN = "ann-refreshed-token";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const API = "https://api.jovi.invalid";
const PRESSED = Date.parse("2026-12-22T15:00:00.000Z");
const held = { businessId: BUSINESS, jobId: JOB, sendUntil: PRESSED + 30_000 };

const won = {
  job: {
    id: JOB,
    businessId: BUSINESS,
    customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
    jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
    status: "accepted",
    techId: ANN,
    address: "412 7th Ave, Brooklyn",
    scheduledAt: null,
    urgent: true,
    quotedPriceCents: null,
    leadSource: null,
    notes: null,
    customFields: {},
    createdAt: "2026-12-14T03:00:00.000Z",
    number: 1001,
    stuck: false,
    durationMinutes: 60,
  },
  customer: { name: "Maria", phone: "+15551112222" },
};

type Answer = { status: number; body?: unknown } | Error;
const refused = (status: number, code: string, message = "No"): Answer => ({
  status,
  body: { error: { code, message } },
});
const noNetwork = new TypeError("Network request failed");

/** What a fake refresh may do to the phone while it runs. */
interface Phone {
  signIn: (session: AuthSession | null) => void;
  wait: (ms: number) => void;
}
const newToken = ({ signIn }: Phone) => signIn({ accessToken: NEW_TOKEN, userId: ANN });

/** The offer screen of one job after a push button press, or opened with no press. */
async function openOffer({
  press,
  token = TOKEN,
  answer,
  secondAnswer = answer,
  onFirstTry = () => undefined,
  onRefresh = newToken,
  screenBehind = true,
  focused = true,
}: {
  press: "accept" | "decline" | null;
  /** The token the phone holds when the offer opens. */
  token?: string;
  answer: Answer;
  /** What every call after the first gets. */
  secondAnswer?: Answer;
  /** Runs while the first call is on its way. */
  onFirstTry?: (phone: Phone) => void;
  onRefresh?: (phone: Phone) => void;
  screenBehind?: boolean;
  /** False: the person opened another screen on top of the offer. */
  focused?: boolean;
}) {
  const { createPressHold, offerFlow } = await load();
  const requests: { url: string; body: unknown; token: string | null }[] = [];
  let next = answer;
  let signedIn: AuthSession | null = { accessToken: token, userId: ANN };
  let tellStore: (session: AuthSession | null) => void = () => undefined;
  const session = createSessionStore({
    ...unconfiguredAuthClient,
    getSession: async () => signedIn,
    onSessionChange: (listener) => {
      tellStore = listener;
      return () => undefined;
    },
  });
  await session.start();
  const api = createApiClient({
    baseUrl: API,
    fetch: async (url, init) => {
      requests.push({
        url,
        body: JSON.parse(init.body ?? "null"),
        token: init.headers.get("authorization"),
      });
      if (requests.length === 1) onFirstTry({ signIn, wait });
      const now = next;
      next = secondAnswer;
      if (now instanceof Error) throw now;
      return { ok: now.status < 400, status: now.status, json: async () => now.body };
    },
    getAccessToken: () => session.accessToken(),
    onUnauthorized: (token) => {
      void session.signOutIfToken(token);
    },
    newId: () => "0193b6a0-7c00-7000-8000-0000000000ee",
  });
  let now = PRESSED;
  const wait = (ms: number) => {
    now += ms;
  };
  const signIn = (person: AuthSession | null) => {
    signedIn = person;
    tellStore(person);
  };
  const refreshSession = vi.fn(async () => onRefresh({ signIn, wait }));
  const hold = createPressHold(() => now);
  if (press !== null) hold.put({ ...held, answer: press });
  const router = { canGoBack: vi.fn(() => screenBehind), back: vi.fn(), replace: vi.fn() };
  const reread = vi.fn();
  let onTop = focused;
  const later: (() => void)[] = [];
  /** One mount of the screen; the hold lives as long as the app. */
  const mount = () =>
    offerFlow({
      businessId: BUSINESS,
      jobId: JOB,
      hold,
      call: api.call,
      refreshSession,
      session,
      now: () => now,
      router,
      reread,
      saveWork: vi.fn(),
      isFocused: () => onTop,
      leaveLater: (leave) => later.push(leave),
    });
  return {
    flow: mount(),
    mount,
    requests,
    router,
    reread,
    session,
    hold,
    refreshSession,
    wait,
    /** The person comes back to the offer screen. */
    comesBack() {
      onTop = true;
      for (const leave of later.splice(0)) leave();
    },
    answerNext: (later: Answer) => {
      next = later;
      secondAnswer = later;
    },
  };
}

const acceptUrl = `${API}/v1/jobs/${JOB}/accept`;
const declineUrl = `${API}/v1/jobs/${JOB}/decline`;
const body = { businessId: BUSINESS };

/** The screen draws again, is left and opened again: a sent press must not go out twice. */
async function showAgain(offer: Awaited<ReturnType<typeof openOffer>>) {
  await offer.flow.sendPress();
  await offer.mount().sendPress();
}

type Way = "push" | "button";
type Press = "accept" | "decline";
const url = { accept: acceptUrl, decline: declineUrl };

/** The offer, and its answer sent from the push or by the button on the screen. */
async function answerFrom(
  way: Way,
  press: Press,
  answers: Omit<Parameters<typeof openOffer>[0], "press">,
) {
  const offer = await openOffer({ press: way === "push" ? press : null, ...answers });
  const send = () => {
    if (way === "push") return offer.flow.sendPress();
    return press === "accept" ? offer.flow.accept(null) : offer.flow.pass();
  };
  return { offer, send };
}

/** Every console line from now on, with all an error or object holds. */
function readLogs(): string[] {
  const said: string[] = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      for (const arg of args) {
        if (arg instanceof Error) said.push(arg.name, arg.message);
        else said.push(typeof arg === "string" ? arg : JSON.stringify(arg));
      }
    });
  }
  return said;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Accept", () => {
  it("Given an open offer, when the tech presses Accept, then `acceptOffer` is called once with the push's job and business, and the job screen opens", async () => {
    expect(acceptOffer.response.schema.safeParse(won).success).toBe(true);
    const offer = await openOffer({ press: "accept", answer: { status: 200, body: won } });

    const outcome = await offer.flow.sendPress();
    await showAgain(offer);

    expect(outcome).toEqual({ kind: "accepted" });
    // One request in all: the offer is not read first.
    expect(offer.requests).toEqual([{ url: acceptUrl, body, token: `Bearer ${TOKEN}` }]);
    expect(offer.router.replace.mock.calls).toEqual([[jobRoute(BUSINESS, JOB)]]);
  });

  it('Given someone else was first (409 `job_taken`), when the tech presses Accept, then "Job taken" shows and no job screen opens', async () => {
    const offer = await openOffer({ press: "accept", answer: refused(409, "job_taken") });

    const outcome = await offer.flow.sendPress();

    expect(outcome).toEqual({ kind: "taken" });
    expect(t("techJob.taken")).toBe("Job taken");
    expect(offer.router.replace).not.toHaveBeenCalled();
  });

  it('Given the job was canceled or the offer declined (404), when the tech presses Accept, then "This offer is no longer open" shows', async () => {
    const offer = await openOffer({ press: "accept", answer: refused(404, "not_found") });

    const outcome = await offer.flow.sendPress();

    expect(outcome).toEqual({ kind: "gone" });
    expect(t("techJob.gone")).toBe("This offer is no longer open");
    expect(offer.router.replace).not.toHaveBeenCalled();
  });

  it("Given no network, when the tech presses Accept, then the no-connection words show, and nothing is sent later when the network is back", async () => {
    const offer = await openOffer({ press: "accept", answer: noNetwork });

    const outcome = await offer.flow.sendPress();
    offer.answerNext({ status: 200, body: won });
    await showAgain(offer);

    expect(offlineText(outcome)).toBe("common.noAnswer");
    expect(offer.requests).toHaveLength(1);
    expect(offer.router.replace).not.toHaveBeenCalled();
  });

  it("Given any other failure, when the tech presses Accept, then the offer shows with the error text and both buttons, and no retry goes out by itself", async () => {
    const offer = await openOffer({
      press: "accept",
      answer: refused(500, "some_new_code", "Something broke"),
    });

    const outcome = await offer.flow.sendPress();
    await showAgain(offer);
    const afterPress = offer.requests.length;
    // Both buttons still work, by hand.
    await offer.flow.accept(null);
    await offer.flow.pass();

    // "failed" keeps the offer card up, with this text over Pass and Accept job.
    expect(outcome).toEqual({
      kind: "failed",
      error: { code: "some_new_code", message: "Something broke" },
    });
    expect(errorMessage({ code: "some_new_code", message: "Something broke" })).toBe(
      "Something broke",
    );
    expect(afterPress).toBe(1);
    expect(offer.requests.map((one) => one.url)).toEqual([acceptUrl, acceptUrl, declineUrl]);
    expect(offer.router.replace).not.toHaveBeenCalled();
    expect(offer.router.back).not.toHaveBeenCalled();
  });
});

describe("Can't", () => {
  it("Given an open offer, when the tech presses Can't, then `declineOffer` is called once, the offers list is read again and the person goes back, or to Today when there is no screen behind", async () => {
    const behind = await openOffer({ press: "decline", answer: { status: 204 } });
    const alone = await openOffer({
      press: "decline",
      answer: { status: 204 },
      screenBehind: false,
    });

    for (const offer of [behind, alone]) {
      await offer.flow.sendPress();
      await showAgain(offer);
    }

    for (const offer of [behind, alone]) {
      expect(offer.requests).toEqual([{ url: declineUrl, body, token: `Bearer ${TOKEN}` }]);
      expect(offer.reread).toHaveBeenCalledTimes(1);
    }
    expect(behind.router.back).toHaveBeenCalledTimes(1);
    expect(behind.router.replace).not.toHaveBeenCalled();
    expect(alone.router.back).not.toHaveBeenCalled();
    expect(alone.router.replace.mock.calls).toEqual([["/today"]]);
  });

  it.each([
    [409, "offer_answered"],
    [404, "not_found"],
  ])(
    "Given the offer was already answered, taken or canceled (409 `offer_answered` or 404), when the tech presses Can't, then it ends the same way with no error (%i %s)",
    async (status, code) => {
      const offer = await openOffer({ press: "decline", answer: refused(status, code) });

      const outcome = await offer.flow.sendPress();

      expect(outcome).toEqual({ kind: "done" });
      expect(offer.reread).toHaveBeenCalledTimes(1);
      expect(offer.router.back).toHaveBeenCalledTimes(1);
    },
  );

  it("Given no network, when the tech presses Can't, then the no-connection words show and nothing is sent later", async () => {
    const offer = await openOffer({ press: "decline", answer: noNetwork });

    const outcome = await offer.flow.sendPress();
    offer.answerNext({ status: 204 });
    await showAgain(offer);

    expect(offlineText(outcome)).toBe("techJob.offline");
    expect(offer.requests).toHaveLength(1);
    expect(offer.router.back).not.toHaveBeenCalled();
  });
});

describe("Who and when", () => {
  it("Given a press opened its offer in time but the screen shows more than 30 s after the press, when the screen takes it, then nothing is sent and the offer shows with its buttons", async () => {
    const late = await openOffer({ press: "accept", answer: { status: 200, body: won } });
    const inTime = await openOffer({ press: "accept", answer: { status: 200, body: won } });
    late.wait(30_001);
    inTime.wait(30_000);

    // `has` false: the screen reads the offer at once instead of waiting for an answer.
    expect(late.hold.has(BUSINESS, JOB)).toBe(false);
    expect(inTime.hold.has(BUSINESS, JOB)).toBe(true);
    expect(await late.flow.sendPress()).toBeNull();
    expect(await inTime.flow.sendPress()).toEqual({ kind: "accepted" });
    expect(late.requests).toEqual([]);
    expect(inTime.requests).toHaveLength(1);
  });

  it("Given a link or route to `/offer/[jobId]` with any extra params, when it opens, then no answer is sent", async () => {
    const offer = await openOffer({ press: null, answer: { status: 200, body: won } });

    const outcome = await offer.flow.sendPress();

    expect(outcome).toBeNull();
    expect(offer.requests).toEqual([]);
    // The route reads these two params only, so an extra one can't reach the screen.
    const route = readSource("app/offer/[jobId].tsx");
    expect(route).toContain("const { jobId, businessId } = useLocalSearchParams");
    expect(route.match(/useLocalSearchParams<([^>]*)>/)?.[1]).toBe(
      "{ jobId: string; businessId: string }",
    );
    expect(readSource("features/tech-job/hooks/use-offer.ts")).not.toContain("SearchParams");
    expect(readSource("features/tech-job/screens/OfferScreen.tsx")).not.toContain("SearchParams");
  });
});

describe("Which screen is on top", () => {
  const OTHER = "0193b6a0-7c00-7000-8000-0000000000c2";
  const offer = { businessId: BUSINESS, jobId: JOB };
  const top = { pathname: `/offer/${JOB}`, businessId: BUSINESS };

  it("Given that offer's screen is on top, when a press opens it, then it replaces the old copy", async () => {
    const { openOffers } = await load();
    const router = { push: vi.fn(), replace: vi.fn() };

    openOffers([offer], top, router);

    expect(router.replace.mock.calls).toEqual([[offerRoute(BUSINESS, JOB)]]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it.each([
    ["Today", { pathname: "/today", businessId: undefined }],
    ["another offer", { ...top, pathname: `/offer/${OTHER}` }],
    ["the job screen", { ...top, pathname: `/job/${JOB}` }],
    ["the same job id in another business", { ...top, businessId: OTHER }],
  ])(
    "Given %s is on top, when a press opens an offer, then it opens above it",
    async (_, shown) => {
      const { openOffers } = await load();
      const router = { push: vi.fn(), replace: vi.fn() };

      openOffers([offer], shown, router);

      expect(router.push.mock.calls).toEqual([[offerRoute(BUSINESS, JOB)]]);
      expect(router.replace).not.toHaveBeenCalled();
    },
  );

  it("Given two presses of one offer wait, when they open, then there is one copy of its screen", async () => {
    const { openOffers } = await load();
    const router = { push: vi.fn(), replace: vi.fn() };

    openOffers([offer, offer], { pathname: "/today", businessId: undefined }, router);

    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it("Given the person opened another screen while Accept was on its way, when the answer comes, then that screen stays, and the job opens once they are back on the offer", async () => {
    const offer = await openOffer({
      press: "accept",
      answer: { status: 200, body: won },
      focused: false,
    });

    const outcome = await offer.flow.sendPress();

    expect(outcome).toEqual({ kind: "accepted" });
    expect(offer.router.replace).not.toHaveBeenCalled();
    offer.comesBack();
    expect(offer.router.replace.mock.calls).toEqual([[jobRoute(BUSINESS, JOB)]]);
  });

  it("Given the person opened another screen while Can't was on its way, when the answer comes, then that screen stays, the offers are read again, and the offer closes once they are back on it", async () => {
    const offer = await openOffer({ press: "decline", answer: { status: 204 }, focused: false });

    await offer.flow.sendPress();

    expect(offer.reread).toHaveBeenCalledTimes(1);
    expect(offer.router.back).not.toHaveBeenCalled();
    expect(offer.router.replace).not.toHaveBeenCalled();
    offer.comesBack();
    expect(offer.router.back).toHaveBeenCalledTimes(1);
  });
});

describe("While a press is sent", () => {
  it.each([
    ["on its way", true, null, true],
    ["accepted", true, { kind: "accepted" }, true],
    ["no network", true, { kind: "accept_offline" }, false],
    ["no network on Can't", true, { kind: "offline" }, false],
    ["another failure", true, { kind: "failed", error: { code: "x", message: "x" } }, false],
    ["no press", false, null, false],
  ] as const)(
    "Given a press (%s), when the screen draws, then it shows the offer only when the person must answer again",
    async (_, fromPress, answer, decides) => {
      const { pressDecides } = await load();

      expect(pressDecides(fromPress, answer)).toBe(decides);
    },
  );
});

describe("Permissions", () => {
  it("Given a press held for one person, when the session ends or another person signs in, then it is never sent", async () => {
    const { createPressHold } = await load();
    const ann = { accessToken: TOKEN, userId: ANN };
    const dan = { accessToken: "d1", userId: DAN };
    for (const next of [null, dan]) {
      let change: (session: AuthSession | null) => void = () => undefined;
      const session = createSessionStore({
        ...unconfiguredAuthClient,
        getSession: async () => ann,
        onSessionChange: (listener) => {
          change = listener;
          return () => undefined;
        },
      });
      const hold = createPressHold(() => PRESSED);
      onPersonLeaves(session, hold.clear);
      await session.start();
      hold.put({ ...held, answer: "accept" });

      change({ ...ann, accessToken: "ann-token-2" });
      const afterRefresh = hold.has(BUSINESS, JOB);
      change(next);

      expect(afterRefresh).toBe(true);
      expect(hold.take(BUSINESS, JOB)).toBeNull();
    }
  });

  it('Given a tech who was disabled or removed, when they press Accept, then the API answers 404 and "This offer is no longer open" shows', async () => {
    // The API's 404 is tested in dispatch.routes.test.ts ("answers from the offer push").
    const offer = await openOffer({ press: "accept", answer: refused(404, "not_found") });

    const outcome = await offer.flow.sendPress();
    await showAgain(offer);

    expect(outcome).toEqual({ kind: "gone" });
    expect(t("techJob.gone")).toBe("This offer is no longer open");
    expect(offer.requests).toHaveLength(1);
  });

  it.each(["no_business", "permission_denied"])(
    "Given a removed tech whose new token has no business, or none where they may accept (403 `%s`), when they press Accept or Can't, then Accept shows \"This offer is no longer open\" and Can't ends with no error",
    async (code) => {
      const accepted = await openOffer({ press: "accept", answer: refused(403, code) });
      const declined = await openOffer({ press: "decline", answer: refused(403, code) });

      expect(await accepted.flow.sendPress()).toEqual({ kind: "gone" });
      expect(await declined.flow.sendPress()).toEqual({ kind: "done" });
      expect(accepted.router.replace).not.toHaveBeenCalled();
      expect(declined.router.back).toHaveBeenCalledTimes(1);
    },
  );

  it("Given a 401, when a press is sent, then the person is signed out and the press is not sent again", async () => {
    const offer = await openOffer({ press: "accept", answer: refused(401, "not_signed_in") });

    await offer.flow.sendPress();
    await vi.waitFor(() => expect(offer.session.state()).toEqual({ status: "signed_out" }));
    offer.answerNext({ status: 200, body: won });
    await showAgain(offer);

    expect(offer.requests).toHaveLength(1);
    expect(offer.router.replace).not.toHaveBeenCalled();
  });

  it("Given a press, when it is handled or fails, then no id, push text or token is logged", async () => {
    const said = readLogs();
    const secrets = [JOB, BUSINESS, ANN, TOKEN, "Maria", "412 7th Ave"];
    const answers: Answer[] = [
      { status: 200, body: won },
      new TypeError(`failed ${secrets.join(" ")}`),
      refused(500, "internal_error", secrets.join(" ")),
    ];

    for (const answer of answers) {
      const offer = await openOffer({ press: "accept", answer });
      await offer.flow.sendPress();
      expect(offer.requests).toHaveLength(1);
    }

    for (const secret of secrets) expect(said.join("\n")).not.toContain(secret);
  });
});

describe("A 403 may be an old token (B395)", () => {
  const oldToken = refused(403, "no_business");

  it.each([
    ["push", "accept", "no_business"],
    ["push", "decline", "permission_denied"],
    ["button", "accept", "permission_denied"],
    ["button", "decline", "no_business"],
  ] as const)(
    "Given a tech whose token is older than their access, when they answer (%s, %s) and get a 403 `%s`, then the session is refreshed once, the same answer is sent once more with the new token, and only the second result shows (Accept opens the job, Can't goes back)",
    async (way, press, code) => {
      const { offer, send } = await answerFrom(way, press, {
        answer: refused(403, code),
        secondAnswer: press === "accept" ? { status: 200, body: won } : { status: 204 },
      });

      const outcome = await send();

      expect(offer.refreshSession).toHaveBeenCalledTimes(1);
      expect(offer.requests).toEqual([
        { url: url[press], body, token: `Bearer ${TOKEN}` },
        { url: url[press], body, token: `Bearer ${NEW_TOKEN}` },
      ]);
      if (press === "accept") {
        expect(outcome).toEqual({ kind: "accepted" });
        expect(offer.router.replace.mock.calls).toEqual([[jobRoute(BUSINESS, JOB)]]);
        expect(offer.router.back).not.toHaveBeenCalled();
      } else {
        expect(outcome).toEqual({ kind: "done" });
        expect(offer.reread).toHaveBeenCalledTimes(1);
        expect(offer.router.back).toHaveBeenCalledTimes(1);
      }
    },
  );

  it('Given the second try gets 409 `job_taken`, when the tech pressed Accept, then "Job taken" shows', async () => {
    const { offer, send } = await answerFrom("push", "accept", {
      answer: oldToken,
      secondAnswer: refused(409, "job_taken"),
    });

    const outcome = await send();

    expect(outcome).toEqual({ kind: "taken" });
    expect(t("techJob.taken")).toBe("Job taken");
    expect(offer.router.replace).not.toHaveBeenCalled();
  });

  it.each([
    ["accept", { kind: "gone" }],
    ["decline", { kind: "done" }],
  ] as const)(
    'Given the second try gets a 403 too, when it lands (%s), then Accept shows "This offer is no longer open", Can\'t ends with no error, and nothing more is refreshed or sent',
    async (press, shown) => {
      const { offer, send } = await answerFrom("push", press, { answer: oldToken });

      const outcome = await send();

      expect(outcome).toEqual(shown);
      expect(t("techJob.gone")).toBe("This offer is no longer open");
      expect(offer.refreshSession).toHaveBeenCalledTimes(1);
      expect(offer.requests).toHaveLength(2);
    },
  );

  // Holds before B395 too: it keeps the retry to a 403 only.
  it.each<[string, Answer]>([
    ["ok", { status: 200, body: won }],
    ["401", refused(401, "unauthorized")],
    ["404", refused(404, "not_found")],
    ["409", refused(409, "job_taken")],
    ["500", refused(500, "internal_error")],
    ["no network", noNetwork],
  ])(
    "Given any answer but a 403 (%s), when it lands, then nothing is refreshed and nothing is sent again",
    async (_, answer) => {
      for (const press of ["accept", "decline"] as const) {
        const { offer, send } = await answerFrom("push", press, { answer });

        await send();

        expect(offer.refreshSession).not.toHaveBeenCalled();
        expect(offer.requests).toHaveLength(1);
      }
    },
  );
});

describe("The refresh goes wrong (B395)", () => {
  const oldToken = refused(403, "no_business");
  const throws = () => {
    throw new Error("refresh failed");
  };
  /** As supabase-js: a failed refresh says nothing and keeps the old token. */
  const saysNothing = () => undefined;

  it.each([
    ["throws", throws],
    ["says nothing", saysNothing],
  ])(
    "Given the refresh fails (%s) and the person is still signed in, when it ends, then the answer is still sent once more, and what that call says shows (no network: the no-connection words)",
    async (_, onRefresh) => {
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const works = await answerFrom("push", "accept", {
        answer: oldToken,
        secondAnswer: { status: 200, body: won },
        onRefresh,
      });
      const accept = await answerFrom("push", "accept", {
        answer: oldToken,
        secondAnswer: noNetwork,
        onRefresh,
      });
      const decline = await answerFrom("push", "decline", {
        answer: oldToken,
        secondAnswer: noNetwork,
        onRefresh,
      });

      const worked = await works.send();
      const acceptOffline = await accept.send();
      const declineOffline = await decline.send();

      expect(worked).toEqual({ kind: "accepted" });
      expect(offlineText(acceptOffline)).toBe("common.noAnswer");
      expect(offlineText(declineOffline)).toBe("techJob.offline");
      for (const { offer } of [works, accept, decline]) {
        expect(offer.refreshSession).toHaveBeenCalledTimes(1);
        expect(offer.requests).toHaveLength(2);
      }
    },
  );

  // The push's 30 s start at the press, not when the screen takes it; a button's at the tap.
  it.each([
    ["push", "accept", "common.noAnswer"],
    ["push", "decline", "techJob.offline"],
    ["button", "accept", "common.noAnswer"],
    ["button", "decline", "techJob.offline"],
  ] as const)(
    "Given the refresh ends more than 30 s after the press or tap (%s, %s), when it ends, then nothing more is sent and the no-connection words show with both buttons",
    async (way, press, words) => {
      const { pressDecides } = await load();
      const beforeSend = way === "push" ? 20_000 : 60_000;
      const left = way === "push" ? 10_000 : 30_000;
      const refreshTakes = (ms: number) => ({
        answer: oldToken,
        secondAnswer: press === "accept" ? { status: 200, body: won } : { status: 204 },
        onRefresh: (phone: Phone) => {
          newToken(phone);
          phone.wait(ms);
        },
      });
      const late = await answerFrom(way, press, refreshTakes(left + 1));
      const inTime = await answerFrom(way, press, refreshTakes(left));
      late.offer.wait(beforeSend);
      inTime.offer.wait(beforeSend);

      const outcome = await late.send();
      await inTime.send();

      expect(offlineText(outcome)).toBe(words);
      // False: the offer shows again, with Pass and Accept job.
      expect(pressDecides(true, outcome)).toBe(false);
      expect(late.offer.requests).toHaveLength(1);
      expect(late.offer.router.back).not.toHaveBeenCalled();
      expect(late.offer.router.replace).not.toHaveBeenCalled();
      expect(inTime.offer.requests).toHaveLength(2);
    },
  );
});

describe("Permissions of the second try (B395)", () => {
  const dan = { accessToken: "dan-access-token", userId: DAN };

  it.each([
    ["the session ends", "the first try", null],
    ["another person signs in", "the first try", dan],
    ["the session ends", "the refresh", null],
    ["another person signs in", "the refresh", dan],
  ])(
    "Given %s during %s, when the refresh ends, then nothing more is sent",
    async (_, when, next) => {
      const change = ({ signIn }: Phone) => signIn(next);
      for (const press of ["accept", "decline"] as const) {
        const { offer, send } = await answerFrom("push", press, {
          answer: refused(403, "no_business"),
          secondAnswer: press === "accept" ? { status: 200, body: won } : { status: 204 },
          ...(when === "the refresh"
            ? { onRefresh: change }
            : { onFirstTry: change, onRefresh: () => undefined }),
        });

        await send();

        expect(offer.refreshSession).toHaveBeenCalledTimes(1);
        expect(offer.requests).toHaveLength(1);
      }
    },
  );

  it("Given an answer that is refreshed and sent again, when it works or fails, then no id or token is logged, and a refresh error is logged by its name only", async () => {
    const said = readLogs();
    const secrets = [JOB, BUSINESS, ANN, TOKEN, NEW_TOKEN, "Maria", "412 7th Ave"];
    const text = secrets.join(" ");
    const refreshError = Object.assign(new Error(text), { name: "AuthRetryableFetchError" });
    const secondAnswers: Answer[] = [
      { status: 200, body: won },
      refused(403, "no_business", text),
      refused(500, "internal_error", text),
      new TypeError(`failed ${text}`),
    ];

    for (const secondAnswer of secondAnswers) {
      for (const onRefresh of [
        newToken,
        () => {
          throw refreshError;
        },
      ]) {
        const { offer, send } = await answerFrom("push", "accept", {
          answer: refused(403, "no_business", text),
          secondAnswer,
          onRefresh,
        });
        await send();
        expect(offer.requests).toHaveLength(2);
      }
    }

    // One line per failed refresh.
    expect(said.filter((part) => part === refreshError.name)).toHaveLength(secondAnswers.length);
    for (const secret of secrets) expect(said.join("\n")).not.toContain(secret);
  });
});

/** A readable token that lists these businesses, as the API's login makes it. */
function tokenFor(...businessIds: string[]): string {
  const businesses = Object.fromEntries(businessIds.map((id) => [id, ["job.accept"]]));
  const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, "");
  return `${part({ alg: "ES256" })}.${part({ sub: ANN, businesses })}.sig`;
}

/** The business the tech already works in; the offer is from `BUSINESS`. */
const FIRST_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const beforeJoin = tokenFor(FIRST_BUSINESS);
const afterJoin = tokenFor(FIRST_BUSINESS, BUSINESS);
const joinedToken = ({ signIn }: Phone) => signIn({ accessToken: afterJoin, userId: ANN });

const readUrl = `${API}/v1/jobs/${JOB}/offer?businessId=${BUSINESS}`;
const openRead = {
  offer: {
    jobId: JOB,
    businessId: BUSINESS,
    jobType: { name: "Car lockout", icon: "car" },
    urgent: true,
    scheduledAt: null,
    sentAt: "2026-12-22T14:59:00.000Z",
    state: "open",
    area: "Brooklyn",
    priceCents: null,
    keepPercent: null,
    keepCents: null,
    usualKeep: null,
  },
};
const readWorks: Answer = { status: 200, body: openRead };

/** Reads the offer as its screen does, with the app's own retry of a failed query. */
async function readOffer(answers: Omit<Parameters<typeof openOffer>[0], "press">) {
  const { offerReadOptions } = await load();
  const offer = await openOffer({ press: null, ...answers });
  // As QueryProvider, but with no wait before the retry.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: 1, retryDelay: 0, staleTime: 30_000 } },
  });
  const page = new QueryObserver(client, {
    ...offerReadOptions,
    queryKey: ["offer", BUSINESS, JOB],
    queryFn: async () => valueOrThrow(await offer.flow.read()).offer,
  });
  const close = page.subscribe(() => undefined);
  await vi.waitFor(() => expect(page.getCurrentResult().fetchStatus).toBe("idle"));
  const { data, error, isPending } = page.getCurrentResult();
  close();
  const state = screenState({ isPending, hasData: data !== undefined, errorCode: codeOf(error) });
  const zone = { locale: "en-US", timeZone: "America/New_York" } as const;
  return { offer, shown: state === "ready" && data ? offerCard(data, zone).kind : state };
}

describe("Reading the offer again after an old token (B513)", () => {
  it.each(["no_business", "permission_denied"])(
    "Given a tech whose token is older than their access, when the offer is read and gets a 403 (`%s`), then the session is refreshed once, the offer is read once more with the new token, and the open offer shows",
    async (code) => {
      expect(getOffer.response.schema.safeParse(openRead).success).toBe(true);

      const { offer, shown } = await readOffer({
        answer: refused(403, code),
        secondAnswer: readWorks,
      });

      expect(shown).toBe("open");
      expect(offer.refreshSession).toHaveBeenCalledTimes(1);
      expect(offer.requests).toEqual([
        { url: readUrl, body: null, token: `Bearer ${TOKEN}` },
        { url: readUrl, body: null, token: `Bearer ${NEW_TOKEN}` },
      ]);
      // vitest can't load the hook: it must read through the flow, not by its own call.
      expect(readSource("features/tech-job/hooks/use-offer.ts")).not.toContain("getOffer");
    },
  );

  it("Given a tech in business A who just joined business B, with a token that lists only A, when B's offer is read and gets a 404, then the session is refreshed once, the offer is read once more, and the open offer shows", async () => {
    const { offer, shown } = await readOffer({
      token: beforeJoin,
      answer: refused(404, "not_found"),
      secondAnswer: readWorks,
      onRefresh: joinedToken,
    });

    expect(shown).toBe("open");
    expect(offer.refreshSession).toHaveBeenCalledTimes(1);
    expect(offer.requests).toEqual([
      { url: readUrl, body: null, token: `Bearer ${beforeJoin}` },
      { url: readUrl, body: null, token: `Bearer ${afterJoin}` },
    ]);
  });

  // Rule 1 of shape.md: the token that was sent is the one that may be old.
  it("Given a token that lists only A renews during the first read, when B's offer gets a 404, then the token held before the read counts: the offer is read once more, and the open offer shows", async () => {
    const { offer, shown } = await readOffer({
      token: beforeJoin,
      answer: refused(404, "not_found"),
      secondAnswer: readWorks,
      onFirstTry: joinedToken,
      onRefresh: joinedToken,
    });

    expect(shown).toBe("open");
    expect(offer.refreshSession).toHaveBeenCalledTimes(1);
    expect(offer.requests.map(({ token }) => token)).toEqual([
      `Bearer ${beforeJoin}`,
      `Bearer ${afterJoin}`,
    ]);
  });

  it.each([
    [403, 403],
    [403, 404],
    [404, 403],
    [404, 404],
  ])(
    'Given the second read is refused too (%i, then %i), when it lands, then "This offer is no longer open" shows, and nothing more is refreshed or read, also not by the query\'s own retry',
    async (first, second) => {
      const refusal = (status: number) =>
        refused(status, status === 403 ? "permission_denied" : "not_found");

      // The new token still has no `BUSINESS`: a third read would refresh again.
      const { offer, shown } = await readOffer({
        token: beforeJoin,
        answer: refusal(first),
        secondAnswer: refusal(second),
        onRefresh: ({ signIn }) => signIn({ accessToken: beforeJoin, userId: ANN }),
      });

      expect(shown).toBe("gone");
      expect(t("techJob.gone")).toBe("This offer is no longer open");
      expect(offer.refreshSession).toHaveBeenCalledTimes(1);
      expect(offer.requests).toHaveLength(2);
      expect(readSource("features/tech-job/hooks/use-offer.ts")).toContain("...offerReadOptions");
    },
  );

  it('Given a 404 while the token lists the offer\'s business, when the offer is read, then nothing is refreshed or read again and "This offer is no longer open" shows', async () => {
    const { offer, shown } = await readOffer({
      token: afterJoin,
      answer: refused(404, "not_found"),
    });

    expect(shown).toBe("gone");
    expect(t("techJob.gone")).toBe("This offer is no longer open");
    expect(offer.refreshSession).not.toHaveBeenCalled();
    expect(offer.requests).toHaveLength(1);
  });

  // `reads` 2: the query's own retry of a failure stays as it was.
  it.each<[string, Answer, string, number]>([
    ["ok", readWorks, "open", 1],
    ["401", refused(401, "unauthorized"), "failed", 2],
    ["500", refused(500, "internal_error"), "failed", 2],
    ["no network", noNetwork, "offline", 2],
  ])(
    "Given any other result (%s), when the offer is read, then nothing is refreshed",
    async (_, answer, shows, reads) => {
      const { offer, shown } = await readOffer({ token: beforeJoin, answer });

      expect(shown).toBe(shows);
      expect(offer.refreshSession).not.toHaveBeenCalled();
      expect(offer.requests).toHaveLength(reads);
    },
  );

  it.each([
    [
      "throws",
      () => {
        throw new Error("refresh failed");
      },
    ],
    ["says nothing", () => undefined],
  ])(
    "Given the refresh fails (%s) and the person is still signed in, when it ends, then the offer is still read once more and what that read says shows",
    async (_, onRefresh) => {
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const answer = refused(403, "no_business");

      const works = await readOffer({ answer, secondAnswer: readWorks, onRefresh });
      const offline = await readOffer({ answer, secondAnswer: noNetwork, onRefresh });

      expect(works.shown).toBe("open");
      expect(works.offer.requests).toHaveLength(2);
      expect(offline.shown).toBe("offline");
      for (const { offer } of [works, offline]) {
        expect(offer.refreshSession).toHaveBeenCalledTimes(1);
      }
    },
  );
});

describe("Answering the offer after a 404 (B513)", () => {
  it.each([
    ["push", "accept"],
    ["push", "decline"],
    ["button", "accept"],
    ["button", "decline"],
  ] as const)(
    "Given a tech in business A who just joined business B, with a token that lists only A, when they answer B's offer (%s, %s) and get a 404, then the session is refreshed once, the same answer is sent once more, and only the second result shows",
    async (way, press) => {
      const { offer, send } = await answerFrom(way, press, {
        token: beforeJoin,
        answer: refused(404, "not_found"),
        // Not a result a lone 404 could give, for Can't too.
        secondAnswer: press === "accept" ? refused(409, "job_taken") : noNetwork,
        onRefresh: joinedToken,
      });

      const outcome = await send();

      expect(offer.refreshSession).toHaveBeenCalledTimes(1);
      expect(offer.requests).toEqual([
        { url: url[press], body, token: `Bearer ${beforeJoin}` },
        { url: url[press], body, token: `Bearer ${afterJoin}` },
      ]);
      expect(outcome).toEqual({ kind: press === "accept" ? "taken" : "offline" });
      expect(offer.router.back).not.toHaveBeenCalled();
    },
  );

  // Holds before B513 too: it keeps the 404 rule to a business the token does not list.
  it.each(["accept", "decline"] as const)(
    "Given a 404 while the token lists the offer's business, when they answer (%s), then nothing is refreshed and nothing is sent again",
    async (press) => {
      const { offer, send } = await answerFrom("button", press, {
        token: afterJoin,
        answer: refused(404, "not_found"),
      });

      const outcome = await send();

      expect(outcome).toEqual({ kind: press === "accept" ? "gone" : "done" });
      expect(offer.refreshSession).not.toHaveBeenCalled();
      expect(offer.requests).toHaveLength(1);
    },
  );
});

describe("Permissions of the second read (B513)", () => {
  const dan = { accessToken: "dan-access-token", userId: DAN };

  it.each([
    ["the session ends", "the first read", null],
    ["another person signs in", "the first read", dan],
    ["the session ends", "the refresh", null],
    ["another person signs in", "the refresh", dan],
  ])(
    "Given %s during %s, when the refresh ends, then nothing more is read",
    async (_, when, next) => {
      const change = ({ signIn }: Phone) => signIn(next);

      const { offer } = await readOffer({
        answer: refused(403, "no_business"),
        secondAnswer: readWorks,
        ...(when === "the refresh"
          ? { onRefresh: change }
          : { onFirstTry: change, onRefresh: () => undefined }),
      });

      expect(offer.requests).toHaveLength(1);
    },
  );

  it("Given a read that is refreshed and sent again, when it works or fails, then no id or token is logged, and a refresh error is logged by its name only", async () => {
    const said = readLogs();
    const secrets = [JOB, BUSINESS, ANN, TOKEN, NEW_TOKEN];
    const text = secrets.join(" ");
    const refreshError = Object.assign(new Error(text), { name: "AuthRetryableFetchError" });
    const refreshFails = () => {
      throw refreshError;
    };
    const secondAnswers: Answer[] = [
      readWorks,
      refused(403, "no_business", text),
      refused(500, "internal_error", text),
      new TypeError(`failed ${text}`),
    ];

    for (const secondAnswer of secondAnswers) {
      for (const onRefresh of [newToken, refreshFails]) {
        const { offer } = await readOffer({
          answer: refused(403, "no_business", text),
          secondAnswer,
          onRefresh,
        });
        expect(offer.refreshSession).toHaveBeenCalledTimes(1);
      }
    }

    // One line per failed refresh.
    expect(said.filter((part) => part === refreshError.name)).toHaveLength(secondAnswers.length);
    for (const secret of secrets) expect(said.join("\n")).not.toContain(secret);
  });
});

// The app has no @types/node (React Native types only), so type just the fs call we use.
function readSource(path: string): string {
  const fs = (
    globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
  ).process.getBuiltinModule("node:fs") as { readFileSync(path: URL, encoding: "utf8"): string };
  return fs.readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
}
