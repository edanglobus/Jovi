// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352): Accept and Pass on Today's offer cards, over
// the real API client and session store with a fake fetch. The rules of one answer (fresh token, one try
// more) are offerFlow's: offer-press.test.ts.
//
// Assumed door (`./today-offers`): createTodayOffers({ call, refreshSession, session, now, haptic, reread })
//   accept(offer), pass(offer)   promises; they have no router, so no page can open
//   shown(offers)    the offers whose card still shows
//   view(offer)      { busy, problem }: both buttons off; the words on the card or null
//   line()           the line over the offers ("Job taken") or null
//   `reread()` reads the offers and the schedule again; it forgets everything when the person leaves
import {
  type AuthSession,
  createApiClient,
  createSessionStore,
  unconfiguredAuthClient,
} from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ANN, DAN, NOW, offer, scheduled, workOf } from "../../../test/today.fake";
import { t } from "../../i18n";

const load = () => import("./today-offers");

const API = "https://api.jovi.invalid";
const mine = offer("c1");
const other = offer("c2");
const { job, customer } = workOf(scheduled("c1", "17:15"), "Maria");
const won = { job, customer: { name: customer.name, phone: customer.phone } };

type Answer = { status: number; body?: unknown } | Error;
const accepted: Answer = { status: 200, body: won };
const passed: Answer = { status: 204 };
const refused = (status: number, code: string): Answer => ({
  status,
  body: { error: { code, message: "No" } },
});
const noNetwork = new TypeError("Network request failed");

/** Today with two offers; each call takes the next answer, the last one repeats. */
async function openToday(...answers: (Answer | Promise<Answer>)[]) {
  const { createTodayOffers } = await load();
  const requests: { url: string; token: string | null }[] = [];
  let signedIn: AuthSession | null = { accessToken: "ann-token", userId: ANN };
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
  const signIn = (person: AuthSession | null) => {
    signedIn = person;
    tellStore(person);
  };
  const { call } = createApiClient({
    baseUrl: API,
    fetch: async (url, init) => {
      requests.push({ url, token: init.headers.get("authorization") });
      const next = answers.length > 1 ? answers.shift() : answers[0];
      const answer = await next;
      if (!answer) throw new Error("no answer set");
      if (answer instanceof Error) throw answer;
      return {
        ok: answer.status < 400,
        status: answer.status,
        json: async () => answer.body,
      };
    },
    getAccessToken: () => session.accessToken(),
    onUnauthorized: () => undefined,
    newId: () => "0193b6a0-7c00-7000-8000-0000000000ee",
  });
  const refreshSession = vi.fn(async () => signIn({ accessToken: "new-token", userId: ANN }));
  const haptic = vi.fn();
  const reread = vi.fn();
  const offers = createTodayOffers({
    call,
    refreshSession,
    session,
    now: () => NOW.getTime(),
    haptic,
    reread,
  });
  return {
    offers,
    requests,
    refreshSession,
    haptic,
    reread,
    signIn,
    cards: () => offers.shown([mine, other]).map((one) => one.jobId),
  };
}
const acceptUrl = `${API}/v1/jobs/${mine.jobId}/accept`;
const declineUrl = `${API}/v1/jobs/${mine.jobId}/decline`;
const both = [mine.jobId, other.jobId];

/** An answer the test gives later. */
function later() {
  let answer: (value: Answer) => void = () => undefined;
  const promise = new Promise<Answer>((resolve) => {
    answer = resolve;
  });
  return { promise, answer };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Accept job on Today", () => {
  it("Given an offer, when Accept job is tapped, then one accept goes out, no page opens, the card goes and offers and schedule are read again", async () => {
    const today = await openToday(accepted);
    const before = today.cards();

    await today.offers.accept(mine);

    expect(before).toEqual(both);
    expect(today.requests.map((one) => one.url)).toEqual([acceptUrl]);
    expect(today.cards()).toEqual([other.jobId]);
    expect(today.reread).toHaveBeenCalledTimes(1);
    expect(today.haptic).toHaveBeenCalledTimes(1);
    expect(today.offers.line()).toBeNull();
  });

  it('Given someone else was first, then the card goes and a line says "Job taken"; a job that is gone says the offer is no longer open', async () => {
    const taken = await openToday(refused(409, "job_taken"));
    const gone = await openToday(refused(404, "not_found"));

    await taken.offers.accept(mine);
    await gone.offers.accept(mine);

    expect([taken.cards(), gone.cards()]).toEqual([[other.jobId], [other.jobId]]);
    expect(taken.offers.line()).toContain("Job taken");
    expect(gone.offers.line()).toContain("This offer is no longer open");
    expect(taken.haptic).not.toHaveBeenCalled();
  });

  it("Given no network, when Accept job is tapped, then the card stays, says so, and nothing is kept to send later", async () => {
    const today = await openToday(noNetwork, accepted);

    await today.offers.accept(mine);
    await new Promise((done) => setTimeout(done, 20));

    expect(today.cards()).toEqual(both);
    expect(today.offers.view(mine)).toEqual({
      busy: false,
      problem: t("common.noAnswer"),
    });
    expect(today.offers.view(other).problem).toBeNull();
    // The network is back, and still only the one try went out.
    expect(today.requests).toHaveLength(1);
  });

  it("Given an answer on its way, then both buttons of that card are off and the other card still works", async () => {
    const slow = later();
    const today = await openToday(slow.promise, passed);

    const sending = today.offers.accept(mine);
    const views = [today.offers.view(mine).busy, today.offers.view(other).busy];
    await today.offers.pass(mine);
    await today.offers.pass(other);
    const urls = today.requests.map((one) => one.url);
    slow.answer(accepted);
    await sending;

    expect(views).toEqual([true, false]);
    expect(urls).toEqual([acceptUrl, `${API}/v1/jobs/${other.jobId}/decline`]);
    expect(today.cards()).toEqual([]);
  });

  it("Given a 403 on Accept, then the session is refreshed and it is sent once more, as on the offer page", async () => {
    const today = await openToday(refused(403, "permission_denied"), accepted);

    await today.offers.accept(mine);

    expect(today.refreshSession).toHaveBeenCalledTimes(1);
    expect(today.requests).toEqual([
      { url: acceptUrl, token: "Bearer ann-token" },
      { url: acceptUrl, token: "Bearer new-token" },
    ]);
    expect(today.cards()).toEqual([other.jobId]);
  });
});

describe("Pass on Today", () => {
  it.each([
    ["taken by the API", passed],
    ["already answered", refused(409, "offer_answered")],
  ])(
    "Given an offer, when Pass is tapped, then one decline goes out and the card goes, also when it was already answered (%s)",
    async (_, answer) => {
      const today = await openToday(answer);

      await today.offers.pass(mine);

      expect(today.requests.map((one) => one.url)).toEqual([declineUrl]);
      expect(today.cards()).toEqual([other.jobId]);
      expect(today.offers.line()).toBeNull();
    },
  );
});

describe("the person leaves", () => {
  it.each([
    ["signs out", null],
    ["someone else signs in", { accessToken: "dan-token", userId: DAN }],
  ])("Given the person %s, then no offer answer of theirs is left", async (_, next) => {
    const slow = later();
    const today = await openToday(refused(409, "job_taken"), slow.promise);
    await today.offers.accept(mine);
    const lineBefore = today.offers.line();
    const sending = today.offers.accept(other);

    today.signIn(next);
    const atOnce = [today.offers.line(), today.offers.view(other).busy];
    slow.answer(noNetwork);
    await sending;

    expect(lineBefore).toContain("Job taken");
    expect(atOnce).toEqual([null, false]);
    expect(today.offers.line()).toBeNull();
    expect(today.offers.view(other).problem).toBeNull();
    expect(today.cards()).toEqual(both);
  });
});
