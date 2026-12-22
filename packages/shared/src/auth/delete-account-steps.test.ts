// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (B324, the lines marked [S]): the
// steps both apps share, over a fake API that keeps an account the way apps/api does (B323, B391).
// Assumed: `createDeleteAccountSteps(deps)` holds one `state()`; words are each app's own, so a
// message is a key here. `beforeDelete`, `onAnswer` and `afterDeleted` are the phone's hooks.
import { describe, expect, it, vi } from "vitest";
import type { ApiClient, ApiResult } from "../contract/client";
import {
  type AccountDeletion,
  type AccountDeletionBusiness,
  deleteMyAccount,
  getAccountDeletion,
  requestAccountDeletionCode,
} from "../contract/identity";
import type { RouteContract } from "../contract/route";
import { createDeleteAccountSteps } from "./delete-account-steps";

const T0 = new Date("2026-12-22T15:00:00Z");
const EMAIL = "avi@example.com";
const CODE = "482917";
const NEW_CODE = "730164";
const BRIGHT_HOME = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";

const READ = getAccountDeletion.id;
const SEND = requestAccountDeletionCode.id;
const DELETE = deleteMyAccount.id;

type Answer = ApiResult<unknown>;
const fail = (status: number, code: string): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});
/** What the client makes of no network, or of an answer that never came: no status. */
const noAnswer: Answer = {
  ok: false,
  error: { code: "service_unavailable", message: "Can't reach the API" },
};
/** What `getApi()` on the web makes of an answer that lands after the session's end. */
const sessionEnded: Answer = {
  ok: false,
  error: { code: "session_ended", message: "The session ended" },
};

const business = (parts: Partial<AccountDeletionBusiness> = {}): AccountDeletionBusiness => ({
  businessId: BRIGHT_HOME,
  name: "Bright Home",
  closes: false,
  balances: [],
  startedJobs: 0,
  ...parts,
});
const owes = { techId: DANI, techName: "Dani", balanceCents: -31_000 };

/** Any answer the contract does not hold is a mistake in the test, not in the code. */
function asContract(route: RouteContract, answer: Answer): Answer {
  if (answer.ok) return { ok: true, value: route.response.schema?.parse(answer.value) };
  const { status, error } = answer;
  const isCommon = status === undefined || status === 401 || status === 500;
  const isListed = route.errors?.some((one) => one.status === status && one.code === error.code);
  if (!isCommon && !isListed) throw new Error(`${route.id} never answers ${status} ${error.code}`);
  return answer;
}

/** One account as the API keeps it: codes, what blocks, and the delete that answers again. */
function fakeAccount(start: AccountDeletionBusiness[] = [business()]) {
  let businesses = start;
  let deletedAt: string | null = null;
  let code: string | null = null;
  let sent = 0;
  const calls: { id: string; input: Record<string, unknown> }[] = [];
  const planned = new Map<string, Answer[]>();
  const lost = new Set<string>();
  const holds = new Map<string, Promise<void>[]>();

  const read = (): Answer => {
    const isOpen = businesses.some((one) => one.balances.length > 0 || one.startedJobs > 0);
    return { ok: true, value: { canDelete: !isOpen, businesses } satisfies AccountDeletion };
  };
  const send = (): Answer => {
    if (deletedAt) return fail(409, "no_login_email");
    code = sent === 0 ? CODE : NEW_CODE;
    sent += 1;
    return { ok: true, value: { resendAfterSeconds: 30, expiresInSeconds: 600 } };
  };
  const remove = (typed: unknown): Answer => {
    if (deletedAt) return { ok: true, value: { deletedAt, closedBusinessIds: [] } };
    if (code === null || typed !== code) return fail(422, "code_invalid");
    if (businesses.some((one) => one.balances.length > 0)) return fail(409, "open_balance");
    if (businesses.some((one) => one.startedJobs > 0)) return fail(409, "started_job");
    deletedAt = "2026-12-22T15:05:00.000Z";
    const closedBusinessIds = businesses.filter((one) => one.closes).map((one) => one.businessId);
    businesses = [];
    return { ok: true, value: { deletedAt, closedBusinessIds } };
  };
  const work = (id: string, body: { code?: unknown } | undefined) => {
    if (id === READ) return read();
    if (id === SEND) return send();
    if (id === DELETE) return remove(body?.code);
    throw new Error(`the flow never calls ${id}`);
  };

  const api = {
    call: (async (route: RouteContract, input: Record<string, unknown>) => {
      calls.push({ id: route.id, input });
      if (route.body) route.body.parse(input.body);
      const plan = planned.get(route.id)?.shift();
      const answer = asContract(route, plan ?? work(route.id, input.body as { code?: unknown }));
      await holds.get(route.id)?.shift();
      return lost.delete(route.id) ? noAnswer : answer;
    }) as ApiClient["call"],
  };
  return {
    api,
    calls,
    count: (id: string) => calls.filter((one) => one.id === id).length,
    /** The route's next answer, with no work done. */
    plan: (id: string, ...answers: Answer[]) =>
      void planned.set(id, [...(planned.get(id) ?? []), ...answers]),
    /** The route's next call is worked, but its answer is lost on the way. */
    loseAnswer: (id: string) => void lost.add(id),
    /** The route's next answer waits until the returned function runs. */
    hold(id: string) {
      let release: () => void = () => undefined;
      const wait = new Promise<void>((resolve) => {
        release = resolve;
      });
      holds.set(id, [...(holds.get(id) ?? []), wait]);
      return () => release();
    },
    nowHas: (next: AccountDeletionBusiness[]) => {
      businesses = next;
    },
    isDeleted: () => deletedAt !== null,
  };
}

function setUp(start?: AccountDeletionBusiness[]) {
  const account = fakeAccount(start);
  let at = T0;
  const logOut = vi.fn(async () => undefined);
  const steps = createDeleteAccountSteps({
    api: account.api,
    email: () => EMAIL,
    now: () => at,
    logOut,
  });
  const wait = (seconds: number) => {
    at = new Date(at.getTime() + seconds * 1000);
  };
  return { account, steps, logOut, wait };
}

/** Opened, DELETE typed, the code asked for. */
async function atCode(start?: AccountDeletionBusiness[]) {
  const flow = setUp(start);
  await flow.steps.open();
  flow.steps.typeWord("DELETE");
  await flow.steps.askCode();
  return flow;
}

/** The delete was sent and worked, but its answer was lost. */
async function afterLostAnswer() {
  const flow = await atCode();
  flow.steps.typeCode(CODE);
  flow.account.loseAnswer(DELETE);
  await flow.steps.deleteAccount();
  return flow;
}

const bodiesOf = (account: ReturnType<typeof fakeAccount>, id: string) =>
  account.calls.filter((one) => one.id === id).map((one) => one.input.body);

describe("What is erased and what blocks (B324)", () => {
  it("Given a balance was settled after delete was closed, when it opens again, then it is read again and the old answer never shows", async () => {
    const { account, steps } = setUp([business({ balances: [owes] })]);
    await steps.open();
    const before = steps.state().deletion;
    steps.close();
    account.nowHas([business()]);
    const release = account.hold(READ);

    const opening = steps.open();
    const meanwhile = { ...steps.state() };
    release();
    await opening;

    expect(before?.businesses[0]?.balances).toEqual([owes]);
    expect(meanwhile).toMatchObject({ step: "loading", deletion: null });
    expect(account.count(READ)).toBe(2);
    expect(steps.state()).toMatchObject({ step: "check", deletion: { canDelete: true } });
  });
});

describe("Type DELETE and get the code (B324)", () => {
  it.each(["", "   ", "REMOVE", "DELETE me", "DELET"])(
    'Given the field is empty or holds another word ("%s"), when the button is pressed, then no code is asked for',
    async (word) => {
      const { account, steps } = setUp();
      await steps.open();
      steps.typeWord(word);

      await steps.askCode();

      expect(steps.state().step).toBe("check");
      expect(account.count(SEND)).toBe(0);
    },
  );

  it('Given " delete " is typed, when the button is pressed, then one code is asked for and the code step shows the login email', async () => {
    const { account, steps } = setUp();
    await steps.open();
    steps.typeWord(" delete ");

    await steps.askCode();

    expect(account.count(SEND)).toBe(1);
    expect(steps.state()).toMatchObject({ step: "code", email: EMAIL, digits: "", message: null });
  });

  it("Given the button is pressed twice at once, then `requestAccountDeletionCode` is called once", async () => {
    const { account, steps } = setUp();
    await steps.open();
    steps.typeWord("DELETE");

    await Promise.all([steps.askCode(), steps.askCode()]);

    expect(account.count(SEND)).toBe(1);
  });

  it("Given the send answers `resend_too_soon`, then the code step opens", async () => {
    const { account, steps } = setUp();
    await steps.open();
    steps.typeWord("DELETE");
    account.plan(SEND, fail(429, "resend_too_soon"));

    await steps.askCode();

    expect(steps.state()).toMatchObject({ step: "code", email: EMAIL });
  });

  it.each([
    ["rate_limited", fail(429, "rate_limited"), "send_limited"],
    ["email_unavailable", fail(503, "email_unavailable"), "send_failed"],
    ["a 5xx", fail(500, "internal_error"), "send_failed"],
    ["no network", noAnswer, "send_failed"],
  ])(
    "Given the send answers `rate_limited`, `email_unavailable` or a 5xx, or finds no network (%s), then the step stays, the message for that answer shows and DELETE stays typed",
    async (_, answer, message) => {
      const { account, steps } = setUp();
      await steps.open();
      steps.typeWord("DELETE");
      account.plan(SEND, answer);

      await steps.askCode();

      expect(steps.state()).toMatchObject({ step: "check", message, word: "DELETE", busy: null });
    },
  );

  it('Given the send answers `no_login_email`, then "This account has no login email. If you just deleted it, log out." shows with Log out and no Try again', async () => {
    const { account, steps, logOut } = setUp();
    await steps.open();
    steps.typeWord("DELETE");
    account.plan(SEND, fail(409, "no_login_email"));

    await steps.askCode();
    const shown = { ...steps.state() };
    const loggedOutAlone = logOut.mock.calls.length;
    await steps.logOut();

    // The apps show Log out and no Try again for this key (their own tests check the words).
    expect(shown).toMatchObject({ message: "no_login_email", unknown: false });
    expect(loggedOutAlone).toBe(0);
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it("Given a code was sent, when fewer than `resendAfterSeconds` have passed, then resend is off with the time left; after it, one press sends one new code and empties the digits", async () => {
    const { account, steps, wait } = await atCode();
    steps.typeCode("123");
    wait(29);

    const early = steps.state().resendIn;
    await steps.resend();
    const sentEarly = account.count(SEND);
    wait(1);
    const late = steps.state().resendIn;
    await Promise.all([steps.resend(), steps.resend()]);

    expect(early).toBe(1);
    expect(sentEarly).toBe(1);
    expect(late).toBe(0);
    expect(account.count(SEND)).toBe(2);
    expect(steps.state()).toMatchObject({ step: "code", digits: "", resendIn: 30 });
  });
});

describe("Delete with the code (B324)", () => {
  it("Given 5 digits, when delete is pressed, then nothing is sent", async () => {
    const { account, steps } = await atCode();
    const before = account.calls.length;
    steps.typeCode("48291");

    await steps.deleteAccount();

    expect(steps.state()).toMatchObject({ step: "code", digits: "48291" });
    expect(account.calls).toHaveLength(before);
  });

  it.each([
    ["a business that now closes", business({ closes: true })],
    ["a new balance", business({ balances: [owes] })],
    ["a new started job", business({ startedJobs: 1 })],
  ])(
    "Given 6 digits, when delete is pressed, then `getAccountDeletion` is read again first; a business that now closes or a new block (%s) shows step 1 and nothing is sent",
    async (_, changed) => {
      const { account, steps } = await atCode();
      steps.typeCode(CODE);
      account.nowHas([changed]);

      await steps.deleteAccount();

      expect(account.count(READ)).toBe(2);
      expect(account.count(DELETE)).toBe(0);
      expect(steps.state()).toMatchObject({ step: "check", deletion: { businesses: [changed] } });
    },
  );

  it("Given 6 digits and nothing changed, when delete is pressed, then `getAccountDeletion` is read again first and the delete is sent after it", async () => {
    const { account, steps } = await atCode([business({ closes: true })]);
    steps.typeCode(CODE);

    await steps.deleteAccount();

    expect(account.calls.map((one) => one.id)).toEqual([READ, SEND, READ, DELETE]);
    expect(account.isDeleted()).toBe(true);
  });

  it.each([
    ["no network", noAnswer],
    ["a busy database", fail(503, "database_busy")],
  ])(
    "Given that read fails (%s), then nothing is sent, the digits stay and Try again shows",
    async (_, answer) => {
      const { account, steps, logOut } = await atCode();
      steps.typeCode(CODE);
      account.plan(READ, answer);

      await steps.deleteAccount();
      const failed = { ...steps.state() };
      const sent = account.count(DELETE);
      // Try again is the same press.
      await steps.deleteAccount();

      expect(sent).toBe(0);
      expect(failed).toMatchObject({
        step: "code",
        digits: CODE,
        message: "check_failed",
        unknown: false,
      });
      expect(bodiesOf(account, DELETE)).toEqual([{ code: CODE }]);
      expect(logOut).toHaveBeenCalledTimes(1);
    },
  );

  it("Given 6 digits, when delete is pressed twice at once, then `deleteMyAccount` is called once with that code", async () => {
    const { account, steps, logOut } = await atCode();
    steps.typeCode(CODE);

    await Promise.all([steps.deleteAccount(), steps.deleteAccount()]);

    expect(bodiesOf(account, DELETE)).toEqual([{ code: CODE }]);
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it('Given a wrong, expired or used up code (`code_invalid`), then the digits are emptied, "That code didn\'t work. Ask for a new one." shows and the person stays logged in', async () => {
    const { steps, logOut } = await atCode();
    steps.typeCode("000000");

    await steps.deleteAccount();

    expect(steps.state()).toMatchObject({ step: "code", digits: "", message: "code_wrong" });
    expect(logOut).not.toHaveBeenCalled();
  });

  it("Given `rate_limited`, then it says to wait a few minutes and the person stays logged in", async () => {
    const { account, steps, logOut } = await atCode();
    steps.typeCode(CODE);
    account.plan(DELETE, fail(429, "rate_limited"));

    await steps.deleteAccount();

    expect(steps.state()).toMatchObject({
      step: "code",
      message: "delete_limited",
      unknown: false,
    });
    expect(logOut).not.toHaveBeenCalled();
  });

  it.each([
    ["open_balance", business({ balances: [owes] })],
    ["started_job", business({ startedJobs: 2 })],
  ])(
    "Given `open_balance` or `started_job` (%s), then step 1 shows again with a fresh read of what blocks",
    async (code, blocked) => {
      const { account, steps, logOut } = await atCode();
      steps.typeCode(CODE);
      const release = account.hold(DELETE);
      account.plan(DELETE, fail(409, code));

      const deleting = steps.deleteAccount();
      // It came up between the read of this press and the delete.
      await vi.waitFor(() => expect(account.count(DELETE)).toBe(1));
      account.nowHas([blocked]);
      release();
      await deleting;

      expect(account.count(READ)).toBe(3);
      expect(steps.state()).toMatchObject({ step: "check", deletion: { businesses: [blocked] } });
      expect(logOut).not.toHaveBeenCalled();
    },
  );

  it("Given the delete answers `no_login_email`, then the same message and Log out show as for the send", async () => {
    const { account, steps, logOut } = await atCode();
    steps.typeCode(CODE);
    account.plan(DELETE, fail(409, "no_login_email"));

    await steps.deleteAccount();
    const shown = { ...steps.state() };
    const loggedOutAlone = logOut.mock.calls.length;
    await steps.logOut();

    expect(shown).toMatchObject({ message: "no_login_email", unknown: false });
    expect(loggedOutAlone).toBe(0);
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["no answer", noAnswer],
    ["a 500", fail(500, "internal_error")],
    ["a busy database", fail(503, "database_busy")],
  ])(
    'Given the delete was sent and got no answer or a 5xx (%s), then "We don\'t know yet if your account was deleted" shows, the digits stay, Try again is the main button and sends the same code, and resend is off',
    async (_, answer) => {
      const { account, steps, logOut, wait } = await atCode();
      steps.typeCode(CODE);
      account.plan(DELETE, answer);

      await steps.deleteAccount();
      const shown = { ...steps.state() };
      const loggedOutEarly = logOut.mock.calls.length;
      wait(60);
      await steps.resend();
      const codesSent = account.count(SEND);
      await steps.deleteAccount();

      expect(shown).toMatchObject({ step: "code", unknown: true, digits: CODE });
      expect(loggedOutEarly).toBe(0);
      expect(codesSent).toBe(1);
      expect(bodiesOf(account, DELETE)).toEqual([{ code: CODE }, { code: CODE }]);
    },
  );

  it("Given a delete with no answer, when Try again gets `rate_limited`, then it says to wait and still says that we don't know yet", async () => {
    const { account, steps, logOut } = await afterLostAnswer();
    account.plan(DELETE, fail(429, "rate_limited"));

    await steps.deleteAccount();

    expect(steps.state()).toMatchObject({
      step: "code",
      message: "delete_limited",
      unknown: true,
      digits: CODE,
    });
    expect(logOut).not.toHaveBeenCalled();
  });

  it("Given a delete with no answer that worked, when delete is closed and opened again, then a send answering `no_login_email` shows Log out", async () => {
    const { steps, logOut } = await afterLostAnswer();
    steps.close();
    await steps.open();
    steps.typeWord("DELETE");

    await steps.askCode();
    const shown = steps.state().message;
    await steps.logOut();

    expect(shown).toBe("no_login_email");
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it("Given a delete with no answer that never landed, when delete is closed and opened again, then any other answer goes on as the first time", async () => {
    const { account, steps, logOut, wait } = await atCode();
    steps.typeCode(CODE);
    account.plan(DELETE, noAnswer);
    await steps.deleteAccount();
    steps.close();
    await steps.open();
    steps.typeWord("DELETE");
    wait(60);

    await steps.askCode();
    const atCodeAgain = { ...steps.state() };
    steps.typeCode(NEW_CODE);
    await steps.deleteAccount();

    expect(atCodeAgain).toMatchObject({ step: "code", digits: "", unknown: false, message: null });
    expect(account.isDeleted()).toBe(true);
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  const ends: [string, Answer][] = [
    ["401", fail(401, "unauthorized")],
    ["session_ended", sessionEnded],
  ];
  it.each(
    ends.flatMap(([name, answer]) =>
      [READ, SEND, DELETE].map((route) => [route, name, answer] as const),
    ),
  )(
    "Given any call (%s) answers 401 or `session_ended` (%s), then the flow stops: no more calls and no log out by the flow",
    async (route, _, answer) => {
      const { account, steps, logOut } = setUp();
      account.plan(route, answer);

      await steps.open();
      steps.typeWord("DELETE");
      await steps.askCode();
      steps.typeCode(CODE);
      await steps.deleteAccount();
      const calls = account.calls.length;
      await steps.askCode();
      await steps.deleteAccount();

      expect(steps.state().step).toBe("stopped");
      expect(account.calls).toHaveLength(calls);
      expect(account.calls.at(-1)?.id).toBe(route);
      expect(logOut).not.toHaveBeenCalled();
    },
  );

  it("Given the first answer was lost and the account is gone, when Try again gets 200, then the person is logged out as after the first", async () => {
    const { account, steps, logOut } = await afterLostAnswer();
    const wasDeleted = account.isDeleted();
    const loggedOutEarly = logOut.mock.calls.length;

    await steps.deleteAccount();

    expect(wasDeleted).toBe(true);
    expect(loggedOutEarly).toBe(0);
    expect(steps.state().step).toBe("deleted");
    expect(logOut).toHaveBeenCalledTimes(1);
  });
});

describe("A step of the app that throws (B324)", () => {
  it.each(["before", "after"])(
    "Given the phone's own step %s the delete throws (a locked keychain), then the flow is not left busy: it never sends before, and still logs out after",
    async (when) => {
      const account = fakeAccount();
      const locked = async () => {
        throw new Error("keychain locked");
      };
      const logOut = vi.fn(async () => undefined);
      const steps = createDeleteAccountSteps({
        api: account.api,
        email: () => EMAIL,
        now: () => T0,
        logOut,
        ...(when === "before" ? { beforeDelete: locked } : { onAnswer: locked }),
      });
      await steps.open();
      steps.typeWord("DELETE");
      await steps.askCode();
      steps.typeCode(CODE);

      await steps.deleteAccount();

      expect(steps.state().busy).toBeNull();
      expect(account.count(DELETE)).toBe(when === "before" ? 0 : 1);
      expect(steps.state().message).toBe(when === "before" ? "check_failed" : null);
      expect(logOut).toHaveBeenCalledTimes(when === "before" ? 0 : 1);
    },
  );
});

describe("Log out after (B324)", () => {
  it("Given the delete has not answered 200, then log out is never called", async () => {
    const { account, steps, logOut } = await atCode();
    steps.typeCode(CODE);
    const release = account.hold(DELETE);

    const deleting = steps.deleteAccount();
    await vi.waitFor(() => expect(account.count(DELETE)).toBe(1));
    const loggedOutBeforeAnswer = logOut.mock.calls.length;
    release();
    await deleting;

    expect(loggedOutBeforeAnswer).toBe(0);
    expect(logOut).toHaveBeenCalledTimes(1);
  });
});

describe("Permissions (B324)", () => {
  it("Given any step, when it calls the API, then no user id, email or business id is sent with the read, the code or the delete", async () => {
    const { account, steps, wait } = await atCode([business({ closes: true })]);
    wait(30);
    await steps.resend();
    steps.typeCode(NEW_CODE);

    await steps.deleteAccount();

    expect(account.calls.map((one) => one.id)).toEqual([READ, SEND, SEND, READ, DELETE]);
    const [remove, ...others] = [...account.calls].reverse();
    expect(remove?.input).toEqual({ body: { code: NEW_CODE } });
    for (const { input } of others) expect(input).toEqual({});
  });
});
