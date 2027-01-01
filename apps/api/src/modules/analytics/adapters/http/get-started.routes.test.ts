// B329 acceptance, API side: GET /v1/get-started and POST /v1/get-started/hide through the app,
// with a fake database. Which step is done, the Hide row, its audit row and the live
// business.manage check are decided by the database (supabase/tests/get_started.sql); here a
// small fake database plays them.
// Spec: agent-os/specs/2026-12-22-1329-get-started
// B471: POST /v1/get-started/confirm-setup, one statement holding
// `analytics.confirm_get_started_setup($1)`, same answers. Spec: 2026-12-23-0043-trade-packs
//
// Doors the builder must match:
// - read: one statement holding `analytics.get_started($1)`, hide: one holding
//   `analytics.hide_get_started($1)`, $1 = businessId, each answering [{ answer }] with answer
//   { outcome: "not_found" } (not a member, live: 404) or { outcome: "ok", steps: [{ key, done }]
//   x5, done_count, all_done, hidden, show }. The database raises 42501 when the caller lost
//   business.manage since the token: 403 permission_denied (not 404).
import { type ApiError, type GetStarted, getStartedStepKeys } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000003a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000003a1";
const DORA = "0193b6a0-7c00-7000-8000-0000000003a2";
const BOB = "0193b6a0-7c00-7000-8000-0000000003b0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000032a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000032b";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["business.manage", "team.manage"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  dora: { userId: DORA, businesses: { [BUSINESS]: ["job.create", "job.assign", "job.view_all"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["business.manage", "team.manage"] } },
};

const KEYS = getStartedStepKeys;

/** The database's ok answer with these steps done. */
function answerOf(done: boolean[], hidden = false) {
  const doneCount = done.filter(Boolean).length;
  const allDone = doneCount === KEYS.length;
  return {
    outcome: "ok",
    steps: KEYS.map((key, i) => ({ key, done: done[i] ?? false })),
    done_count: doneCount,
    all_done: allDone,
    hidden,
    show: !hidden && !allDone,
  };
}

const NONE = [false, false, false, false, false];
const TWO = [false, true, true, false, false];
const ALL = [true, true, true, true, true];

type Options = { done?: boolean[]; hidden?: boolean; notFound?: boolean; refuse?: boolean };

function setup(options: Options = {}) {
  const state = { hidden: options.hidden ?? false, confirmed: false };
  const db = createFakeDb((text) => {
    const isHide = text.includes("analytics.hide_get_started(");
    const isRead = text.includes("analytics.get_started(");
    const isConfirm = text.includes("analytics.confirm_get_started_setup(");
    if (!isHide && !isRead && !isConfirm) return [{}];
    if (options.refuse) throw dbRefused("only someone who manages the business reads get started");
    if (options.notFound) return [{ answer: { outcome: "not_found" } }];
    if (isHide) state.hidden = true;
    if (isConfirm) state.confirmed = true;
    const [first = false, ...others] = options.done ?? NONE;
    return [{ answer: answerOf([first || state.confirmed, ...others], state.hidden) }];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const auth = (token: string): Record<string, string> => ({ authorization: `Bearer ${token}` });
  const read = (query: string, token = "olive") =>
    app.request(`/v1/get-started?${query}`, { headers: auth(token) });
  const hide = (body: Record<string, unknown>, token = "olive") =>
    app.request("/v1/get-started/hide", {
      method: "POST",
      headers: { ...auth(token), "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const confirm = (body: Record<string, unknown>, token = "olive") =>
    app.request("/v1/get-started/confirm-setup", {
      method: "POST",
      headers: { ...auth(token), "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const confirmCalls = () =>
    db.calls.filter((c) => c.text.includes("analytics.confirm_get_started_setup("));
  const hideCalls = () => db.calls.filter((c) => c.text.includes("analytics.hide_get_started"));
  const readCalls = () => db.calls.filter((c) => c.text.includes("analytics.get_started("));
  return { db, state, read, hide, confirm, hideCalls, readCalls, confirmCalls };
}

const errorOf = async (response: Response) => ((await response.clone().json()) as ApiError).error;

describe("GET /v1/get-started", () => {
  it("Given a business just created by signup, when the owner reads get started, then all 5 steps are in order and not done, doneCount 0, allDone false, hidden false, show true", async () => {
    const { read, readCalls } = setup();

    const response = await read(`businessId=${BUSINESS}`);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({
      steps: KEYS.map((key) => ({ key, done: false })),
      doneCount: 0,
      allDone: false,
      hidden: false,
      show: true,
    } satisfies GetStarted);
    expect(readCalls()).toHaveLength(1);
    expect(readCalls()[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS] });
    expect(readCalls()[0]?.text).toContain("analytics.get_started($1)");
  });

  it("Given 2 steps are done, when the owner reads get started, then doneCount is 2 and show is true", async () => {
    const { read } = setup({ done: TWO });

    const response = await read(`businessId=${BUSINESS}`);

    expect(response.status, await response.clone().text()).toBe(200);
    const body = (await response.json()) as GetStarted;
    expect(body.steps).toEqual(KEYS.map((key, i) => ({ key, done: TWO[i] })));
    expect(body).toMatchObject({ doneCount: 2, allDone: false, hidden: false, show: true });
  });

  it("Given all 5 steps are done, when the owner reads get started, then doneCount is 5, allDone true and show false", async () => {
    const { read } = setup({ done: ALL });

    const response = await read(`businessId=${BUSINESS}`);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toMatchObject({ doneCount: 5, allDone: true, show: false });
  });

  it("Given the owner hid it, when anyone with business.manage reads get started later, then hidden is true (kept for the business)", async () => {
    const { read } = setup({ done: TWO, hidden: true });

    const response = await read(`businessId=${BUSINESS}`);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toMatchObject({ hidden: true, show: false, doneCount: 2 });
  });
});

describe("POST /v1/get-started/hide", () => {
  it("Given the card shows, when the owner hides it, then the answer is 200 with hidden true and show false, and the steps unchanged", async () => {
    const { read, hide, hideCalls } = setup({ done: TWO });
    const before = (await (await read(`businessId=${BUSINESS}`)).json()) as GetStarted;

    const response = await hide({ businessId: BUSINESS });

    expect(response.status, await response.clone().text()).toBe(200);
    const body = (await response.json()) as GetStarted;
    expect(body).toMatchObject({ hidden: true, show: false });
    expect(body.steps).toEqual(before.steps);
    expect(hideCalls()).toHaveLength(1);
    expect(hideCalls()[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS] });
    expect(hideCalls()[0]?.text).toContain("analytics.hide_get_started($1)");
  });

  it("Given it is hidden, when the owner hides it again, then the answer is the same 200", async () => {
    const { hide } = setup({ done: TWO });
    const first = await hide({ businessId: BUSINESS });

    const again = await hide({ businessId: BUSINESS });

    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await again.json()).toEqual(await first.json());
  });
});

describe("get started errors", () => {
  it.each([
    ["missing", ""],
    ["not a UUID", "businessId=not-a-uuid"],
  ])(
    "Given businessId is %s, when the owner reads, then the answer is 400 validation_failed and nothing is saved",
    async (_, query) => {
      const { read, db } = setup();

      const response = await read(query);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    },
  );

  it.each([
    ["missing", {}],
    ["not a UUID", { businessId: "not-a-uuid" }],
  ])(
    "Given businessId is %s, when the owner hides, then the answer is 400 validation_failed and nothing is saved",
    async (_, body) => {
      const { hide, db } = setup();

      const response = await hide(body);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    },
  );
});

describe("get started permissions", () => {
  it.each([
    ["tech", "ann"],
    ["dispatcher", "dora"],
  ])(
    "Given a %s of business A (no business.manage), when they read or hide A's get started, then they get 403 permission_denied and nothing is saved",
    async (_, token) => {
      const { read, hide, db } = setup();

      const readResponse = await read(`businessId=${BUSINESS}`, token);
      const hideResponse = await hide({ businessId: BUSINESS }, token);

      expect([readResponse.status, hideResponse.status]).toEqual([403, 403]);
      expect((await errorOf(readResponse)).code).toBe("permission_denied");
      expect((await errorOf(hideResponse)).code).toBe("permission_denied");
      expect(db.calls).toHaveLength(0);
    },
  );

  it("Given the owner lost business.manage after the token was issued, when they read or hide, then they get 403 (checked live)", async () => {
    const { read, hide, readCalls, hideCalls } = setup({ refuse: true });

    const readResponse = await read(`businessId=${BUSINESS}`);
    const hideResponse = await hide({ businessId: BUSINESS });

    expect([readResponse.status, hideResponse.status]).toEqual([403, 403]);
    expect((await errorOf(readResponse)).code).toBe("permission_denied");
    expect((await errorOf(hideResponse)).code).toBe("permission_denied");
    // The live check is the database's: both routes asked it.
    expect([readCalls().length, hideCalls().length]).toEqual([1, 1]);
  });

  it("Given the owner of business B, when they read or hide business A's get started, then they get 404 not_found and A is not hidden", async () => {
    const { read, hide, db } = setup();

    const readResponse = await read(`businessId=${BUSINESS}`, "bob");
    const hideResponse = await hide({ businessId: BUSINESS }, "bob");

    expect([readResponse.status, hideResponse.status]).toEqual([404, 404]);
    expect((await errorOf(readResponse)).code).toBe("not_found");
    expect((await errorOf(hideResponse)).code).toBe("not_found");
    // The routes themselves answer, not the app's "No such route".
    expect((await errorOf(readResponse)).message).not.toBe("No such route");
    expect((await errorOf(hideResponse)).message).not.toBe("No such route");
    expect(db.calls).toHaveLength(0);
  });

  it("Given the database answers not_found (membership ended since the token), when the owner reads or hides, then they get 404 not_found", async () => {
    const { read, hide } = setup({ notFound: true });

    const readResponse = await read(`businessId=${BUSINESS}`);
    const hideResponse = await hide({ businessId: BUSINESS });

    expect([readResponse.status, hideResponse.status]).toEqual([404, 404]);
    expect((await errorOf(readResponse)).message).not.toBe("No such route");
    expect((await errorOf(hideResponse)).message).not.toBe("No such route");
  });
});

// Spec: agent-os/specs/2026-12-23-0043-trade-packs (B471)
describe("POST /v1/get-started/confirm-setup", () => {
  it("Given a new business with nothing changed, when the owner confirms setup, then the answer is 200, job_types_and_split is done, doneCount is 1, and the other steps are unchanged", async () => {
    const { confirm, confirmCalls } = setup();

    const response = await confirm({ businessId: BUSINESS });

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({
      steps: KEYS.map((key) => ({ key, done: key === "job_types_and_split" })),
      doneCount: 1,
      allDone: false,
      hidden: false,
      show: true,
    } satisfies GetStarted);
    expect(confirmCalls()).toHaveLength(1);
    expect(confirmCalls()[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS] });
  });

  it("Given a confirmed business, when the owner confirms again, then the answer is the same", async () => {
    const { confirm } = setup();
    const first = await confirm({ businessId: BUSINESS });

    const again = await confirm({ businessId: BUSINESS });

    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await again.json()).toEqual(await first.json());
  });

  it("Given a hidden card, when the owner confirms, then the step is done and hidden stays true", async () => {
    const { confirm } = setup({ hidden: true });

    const response = await confirm({ businessId: BUSINESS });

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toMatchObject({ doneCount: 1, hidden: true, show: false });
  });

  it.each([
    ["missing", {}],
    ["not a UUID", { businessId: "not-a-uuid" }],
  ])(
    "Given businessId is %s, when setup is confirmed, then the answer is 400 validation_failed and nothing is saved",
    async (_, body) => {
      const { confirm, db } = setup();

      const response = await confirm(body);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    },
  );

  it.each([
    ["tech", "ann"],
    ["dispatcher", "dora"],
  ])(
    "Given a %s of business A (no business.manage), when they confirm A's setup, then they get 403 permission_denied and nothing is saved",
    async (_, token) => {
      const { confirm, db } = setup();

      const response = await confirm({ businessId: BUSINESS }, token);

      expect(response.status).toBe(403);
      expect((await errorOf(response)).code).toBe("permission_denied");
      expect(db.calls).toHaveLength(0);
    },
  );

  it("Given the owner lost business.manage after the token was issued, when they confirm, then they get 403 (checked live)", async () => {
    const { confirm, confirmCalls } = setup({ refuse: true });

    const response = await confirm({ businessId: BUSINESS });

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(confirmCalls()).toHaveLength(1);
  });

  it("Given the owner of business B, when they confirm business A's setup, then they get 404 not_found and A is not confirmed", async () => {
    const { confirm, db, state } = setup();

    const response = await confirm({ businessId: BUSINESS }, "bob");

    expect(response.status).toBe(404);
    const error = await errorOf(response);
    expect(error.code).toBe("not_found");
    // The route itself answers, not the app's "No such route".
    expect(error.message).not.toBe("No such route");
    expect(db.calls).toHaveLength(0);
    expect(state.confirmed).toBe(false);
  });

  it("Given the database answers not_found (membership ended since the token), when the owner confirms, then they get 404 not_found", async () => {
    const { confirm, confirmCalls } = setup({ notFound: true });

    const response = await confirm({ businessId: BUSINESS });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(confirmCalls()).toHaveLength(1);
  });
});

// B537 acceptance, API side: `steps=needed` is one statement holding
// `analytics.get_started_needed($1)`, answering like `analytics.get_started` with 3 or 5 steps.
// Which steps come is the database's (supabase/tests/get_started.sql).
// Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade
describe("GET /v1/get-started?steps=needed (B537)", () => {
  const ALONE_KEYS = ["job_types_and_split", "create_job", "close_job"] as const;
  const aloneAnswer = {
    outcome: "ok",
    steps: ALONE_KEYS.map((key, i) => ({ key, done: i === 0 })),
    done_count: 1,
    all_done: false,
    hidden: false,
    show: true,
  };

  function neededSetup(answer: () => unknown = () => aloneAnswer) {
    const db = createFakeDb((text) => {
      if (text.includes("analytics.get_started_needed(")) return [{ answer: answer() }];
      if (text.includes("analytics.get_started(")) return [{ answer: answerOf(TWO) }];
      return [{}];
    });
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async (token) => callers[token] as Caller,
      db,
    });
    const read = (steps: string, token = "olive") =>
      app.request(`/v1/get-started?businessId=${BUSINESS}${steps}`, {
        headers: { authorization: `Bearer ${token}` },
      });
    const asked = () =>
      db.calls.filter((call) => call.text.includes("analytics.get_started_needed("));
    return { read, asked };
  }

  it("Given an owner who is alone, when they read with `steps=needed`, then the 3 steps come with their own counts; without `steps`, then all 5 steps, counted over 5", async () => {
    const { read, asked } = neededSetup();

    const needed = await read("&steps=needed");
    const all = await read("");

    expect([needed.status, all.status]).toEqual([200, 200]);
    expect(await needed.json()).toEqual({
      steps: ALONE_KEYS.map((key, i) => ({ key, done: i === 0 })),
      doneCount: 1,
      allDone: false,
      hidden: false,
      show: true,
    } satisfies GetStarted);
    expect(((await all.json()) as GetStarted).steps.map((step) => step.key)).toEqual([...KEYS]);
    expect(asked()).toHaveLength(1);
    expect(asked()[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS] });
  });

  // Spec: agent-os/specs/2027-01-01-2230-first-steps-address
  it("Given `steps=with_address`, then the address step comes with the rest, from its own statement", async () => {
    const steps = [
      { key: "job_types_and_split", done: true },
      { key: "add_address", done: false },
      { key: "create_job", done: false },
      { key: "close_job", done: false },
    ];
    const db = createFakeDb((text) =>
      text.includes("analytics.get_started_with_address(")
        ? [{ answer: { ...aloneAnswer, steps } }]
        : [{}],
    );
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async (token) => callers[token] as Caller,
      db,
    });

    const answer = await app.request(`/v1/get-started?businessId=${BUSINESS}&steps=with_address`, {
      headers: { authorization: "Bearer olive" },
    });

    expect(answer.status).toBe(200);
    expect(((await answer.json()) as GetStarted).steps).toEqual(steps);
  });

  it("Given `steps` is another word, when get started is read, then the answer is 400 `validation_failed`", async () => {
    const { read, asked } = neededSetup();

    const refused = await read("&steps=all");
    const before = asked().length;
    await read("&steps=needed");

    expect(refused.status).toBe(400);
    expect((await errorOf(refused)).code).toBe("validation_failed");
    expect([before, asked().length]).toEqual([0, 1]);
  });

  it("Given a tech or dispatcher of business A (no `business.manage`), when they read get started with `steps=needed`, then they get 403 `permission_denied`; the owner of business B gets 404 `not_found`", async () => {
    const { read, asked } = neededSetup();

    const answers = [];
    for (const token of ["ann", "dora", "bob"]) {
      const response = await read("&steps=needed", token);
      answers.push([response.status, (await errorOf(response)).code]);
    }
    const before = asked().length;
    await read("&steps=needed");

    expect(answers).toEqual([
      [403, "permission_denied"],
      [403, "permission_denied"],
      [404, "not_found"],
    ]);
    // Only the owner's read reaches the database.
    expect([before, asked().length]).toEqual([0, 1]);
  });

  it("Given the owner lost `business.manage` after the token was issued, when they read with `steps=needed`, then they get 403 (checked live); given they are no member any more, then 404", async () => {
    const lost = neededSetup(() => {
      throw dbRefused("only someone who manages the business reads get started");
    });
    const gone = neededSetup(() => ({ outcome: "not_found" }));

    const refused = await lost.read("&steps=needed");
    const missing = await gone.read("&steps=needed");

    expect([refused.status, missing.status]).toEqual([403, 404]);
    expect((await errorOf(refused)).code).toBe("permission_denied");
    expect((await errorOf(missing)).code).toBe("not_found");
  });
});
