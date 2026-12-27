// Spec: agent-os/specs/2026-12-23-2300-phone-who-is-free-later (B567): What is asked, Old answers.
// Assumed free-at.ts:
//   freeAtOptions(businessId, asked: { start, minutes } | null, call) -> TanStack query options, where
//     `call(route, { query })` is `api.call`
//   answerFor(asked, the query's result) -> TechFreeAt[] | null
//   settleAfter(ms, run) -> stop
import type { ApiResult, JobType } from "@jovi/shared";
import { environmentManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  B,
  board,
  DANI,
  fakeCall,
  filled,
  freeAt,
  freeAtAnswer,
  lockout,
  MIKE,
  offline,
  TWO_PM,
} from "./fake-new-job";
import type { NewJobDraft } from "./form";
import { answerFor, freeAtOptions, isFirstAsk, settleAfter, timeToAsk } from "./free-at";

const FOUR_PM = "2026-12-15T22:00:00.000Z";
const two = { start: TWO_PM, minutes: 45 };
const four = { start: FOUR_PM, minutes: 45 };
const longer = { start: TWO_PM, minutes: 90 };
const mikeFree = freeAtAnswer(freeAt(MIKE));
const daniFree = freeAtAnswer(freeAt(DANI));

type Call = Parameters<typeof freeAtOptions>[2];
type Asked = typeof two | null;

let client: QueryClient;
const stops: (() => void)[] = [];

beforeEach(() => {
  // In node TanStack thinks it is a server and never asks again.
  environmentManager.setIsServer(() => false);
  vi.useFakeTimers({ now: new Date("2026-12-15T15:07:00.000Z") });
  // The app holds reads for 30 s, so the options must turn that off themselves.
  client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } });
});

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  client.clear();
  vi.useRealTimers();
  environmentManager.setIsServer(() => typeof window === "undefined");
});

const settle = () => vi.advanceTimersByTimeAsync(1);

/** The query as the hook holds it: `ask` is the form changing. */
function watch(call: Call, asked: Asked, businessId = A) {
  const options = (next: Asked) => freeAtOptions(businessId, next, call);
  const observer = new QueryObserver(client, options(asked));
  // Subscribing is what starts the read, as a drawn form does.
  stops.push(observer.subscribe(() => undefined));
  return {
    ask: (next: Asked) => observer.setOptions(options(next)),
    answer: (form: Asked = asked) => answerFor(form, observer.getCurrentResult()),
    isFirst: () => isFirstAsk(null, observer.getCurrentResult()),
    status: () => observer.getCurrentResult().status,
  };
}

const idsOf = (techs: readonly { techId: string }[] | null) =>
  techs?.map((one) => one.techId) ?? null;

describe("What is asked", () => {
  it("Given a business, a time and a length, then `listTechsFreeAt` is sent once with just those three", async () => {
    const api = fakeCall({ listTechsFreeAt: [mikeFree] });

    watch(api.call, two);
    await settle();

    expect(api.routes()).toEqual(["listTechsFreeAt"]);
    expect(api.sent[0]?.input).toEqual({ query: { businessId: A, ...two } });
  });

  it("Given nothing to ask about, then the query sends nothing", async () => {
    const api = fakeCall({});

    const query = watch(api.call, null);
    await vi.advanceTimersByTimeAsync(120_000);

    expect(api.routes()).toEqual([]);
    expect(query.answer()).toBeNull();
  });
});

describe("Old answers", () => {
  it("Given an answer for 2:00 PM, when the form says 4:00 PM or another length, then there is no answer; the same time and length, then it counts", async () => {
    const api = fakeCall({ listTechsFreeAt: [mikeFree] });
    const query = watch(api.call, two);
    await settle();

    const shown = [four, longer, null, { ...two }].map((form) => idsOf(query.answer(form)));

    expect(shown).toEqual([null, null, null, [MIKE]]);
  });

  it("Given the answer for 2:00 PM comes after the one for 4:00 PM, then 4:00 PM's answer stays", async () => {
    const answers = new Map<unknown, (result: ApiResult<unknown>) => void>();
    const call = ((_route: unknown, input: { query: { start: string } }) =>
      new Promise<ApiResult<unknown>>((done) => answers.set(input.query.start, done))) as Call;
    const query = watch(call, two);
    await settle();
    query.ask(four);
    await settle();

    answers.get(FOUR_PM)?.(daniFree);
    await settle();
    answers.get(TWO_PM)?.(mikeFree);
    await settle();

    expect(idsOf(query.answer(four))).toEqual([DANI]);
  });

  it("Given three changes within 250 ms, then only the last one is asked", async () => {
    const asked: string[] = [];
    const change = (value: string) => settleAfter(250, () => asked.push(value));

    const first = change("2:00");
    await vi.advanceTimersByTimeAsync(100);
    first();
    const second = change("3:00");
    await vi.advanceTimersByTimeAsync(100);
    second();
    change("4:00");
    await vi.advanceTimersByTimeAsync(249);
    const early = [...asked];
    await vi.advanceTimersByTimeAsync(1);

    expect(early).toEqual([]);
    expect(asked).toEqual(["4:00"]);
  });

  it("Given a time that was asked before, when it is chosen again, then it is asked again and the old answer does not show", async () => {
    const api = fakeCall({ listTechsFreeAt: [mikeFree, daniFree, daniFree] });
    const query = watch(api.call, two);
    await settle();
    query.ask(four);
    await settle();

    query.ask(two);
    const atOnce = query.answer(two);
    await settle();

    expect(atOnce).toBeNull();
    expect(api.sent.map((one) => one.input.query?.start)).toEqual([TWO_PM, FOUR_PM, TWO_PM]);
    expect(idsOf(query.answer(two))).toEqual([DANI]);
  });

  it("Given the form stays open for 60 seconds, then it is asked again", async () => {
    const api = fakeCall({ listTechsFreeAt: [mikeFree, daniFree] });
    const query = watch(api.call, two);
    await settle();

    await vi.advanceTimersByTimeAsync(60_000);

    expect(api.routes()).toEqual(["listTechsFreeAt", "listTechsFreeAt"]);
    expect(idsOf(query.answer())).toEqual([DANI]);
  });

  it("Given the first read failed, while the next one runs, then it does not go back to loading", async () => {
    const waiting = new Promise<ApiResult<unknown>>(() => undefined);
    const tries = [Promise.resolve(offline as ApiResult<unknown>), waiting];
    const query = watch((() => tries.shift()) as unknown as Call, two);
    const atFirst = query.isFirst();
    await settle();

    await vi.advanceTimersByTimeAsync(60_000);

    expect(atFirst).toBe(true);
    // TanStack itself calls a new try pending.
    expect(query.status()).toBe("pending");
    expect(query.isFirst()).toBe(false);
  });

  it("Given an answer, when the next read fails, then the answer is gone", async () => {
    const api = fakeCall({ listTechsFreeAt: [mikeFree, offline] });
    const query = watch(api.call, two);
    await settle();
    const before = idsOf(query.answer());

    await vi.advanceTimersByTimeAsync(60_000);

    expect(before).toEqual([MIKE]);
    expect(query.answer()).toBeNull();
  });
});

describe("Permissions", () => {
  it("Given businesses A and B with the same time, then A's answer is never B's", async () => {
    const api = fakeCall({ listTechsFreeAt: [mikeFree, daniFree] });
    const ofA = watch(api.call, two);
    await settle();

    const ofB = watch(api.call, two, B);
    const atOnce = ofB.answer();
    await settle();

    expect(atOnce).toBeNull();
    expect(api.sent.map((one) => one.input.query?.businessId)).toEqual([A, B]);
    expect([idsOf(ofA.answer()), idsOf(ofB.answer())]).toEqual([[MIKE], [DANI]]);
  });

  it("Given a 403 or 404, then no answer is shown", async () => {
    const refused = ([403, 404] as const).map(
      (status): ApiResult<unknown> => ({
        ok: false,
        status,
        error: { code: status === 403 ? "forbidden" : "not_found", message: "No" },
      }),
    );
    const api = fakeCall({ listTechsFreeAt: [...refused] });

    const first = watch(api.call, two);
    await settle();
    const second = watch(api.call, four);
    await settle();

    expect(api.routes()).toHaveLength(2);
    expect([first.answer(), second.answer()]).toEqual([null, null]);
  });
});

// When the hook asks: the lines on what is not asked, with the whole view.
describe("When it is asked", () => {
  const now = new Date("2026-12-15T15:07:00.000Z");
  const can = { canAssign: true, canAccept: true, canList: true };
  const later = { when: "today", scheduledAt: TWO_PM } as const;
  const mike = { id: MIKE, name: "Mike Tan" };

  it("Given a later time and All free techs or One tech, then the shown length is asked: the job type's, else the picked one", () => {
    const drafts = [
      filled(later),
      filled({ ...later, durationMinutes: 90 }),
      filled({ ...later, who: "assign", assignTo: mike }),
    ];

    const asked = drafts.map((draft) => timeToAsk({ draft, can, techs: board }, lockout, now));

    const typeLength = { start: TWO_PM, minutes: lockout.durationMinutes };
    expect(asked).toEqual([typeLength, longer, typeLength]);
  });

  it("Given Now, no job type or a passed time, then nothing is asked", () => {
    const ask = (draft: NewJobDraft, type: JobType | undefined, at = now) =>
      timeToAsk({ draft, can, techs: board }, type, at);

    const asked = [
      ask(filled({ when: "now" }), lockout),
      ask(filled(later), undefined),
      ask(filled(later), lockout, new Date(TWO_PM)),
    ];

    expect(asked).toEqual([null, null, null]);
  });

  it("Given Me, picked techs or Decide later, then it is asked too: every row says who is free (B858)", () => {
    const choices = ["self", "pick", "none"] as const;

    const asked = choices.map((who) =>
      timeToAsk({ draft: filled({ ...later, who }), can, techs: board }, lockout, now),
    );

    expect(asked).toEqual(choices.map(() => ({ start: TWO_PM, minutes: 45 })));
  });

  it("Given no `job.assign` or no board, then nothing is asked", () => {
    const draft = filled(later);

    const asked = [
      timeToAsk({ draft, can: { ...can, canAssign: false }, techs: board }, lockout, now),
      timeToAsk({ draft, can, techs: null }, lockout, now),
    ];

    expect(asked).toEqual([null, null]);
  });
});
