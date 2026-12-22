// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (B324, "The mark on the phone" and
// "Unsent work on the phone"): what the phone keeps about a delete, and the wipe it owes. A phone
// is a storage map and a session; a new `createAccountWipe` on the same map is an app start.
import type { ApiResult, SessionState } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCOUNT_DELETE_KEY, createAccountWipe } from "./account-wipe";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const T0 = Date.parse("2026-12-22T15:00:00Z");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const HOUR = 60 * MINUTE;

type Answer = ApiResult<unknown>;
const fail = (status: number, code: string): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});
const noAnswer: Answer = {
  ok: false,
  error: { code: "service_unavailable", message: "Can't reach the API" },
};
const deleted: Answer = {
  ok: true,
  value: { deletedAt: "2026-12-22T15:05:00.000Z", closedBusinessIds: [] },
};
const codeSent: Answer = { ok: true, value: { resendAfterSeconds: 30, expiresInSeconds: 600 } };

/** An access token made at this time (ms, the server's clock); it lives an hour. */
const tokenMadeAt = (at: number) => {
  const iat = Math.floor(at / 1000);
  return `header.${btoa(JSON.stringify({ iat, exp: iat + 3600 }))}.signature`;
};

/** One phone: its storage and clock outlive the app. `clockOff`: how far its clock is ahead. */
function phone(clockOff = 0) {
  const values = new Map<string, string>();
  let at = T0 + clockOff;
  let writeFails = false;
  const storage = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      if (writeFails) throw new Error("keychain locked");
      values.set(key, value);
    },
    removeItem: async (key: string) => {
      values.delete(key);
    },
  };

  /** An app start with this person signed in (null: no one). `wiped` lists each wipe asked. */
  async function start(
    userId: string | null,
    step?: (userId: string) => Promise<void>,
    token?: string,
  ) {
    const toState = (id: string | null, accessToken = `token-${id}`): SessionState =>
      id ? { status: "signed_in", session: { accessToken, userId: id } } : { status: "signed_out" };
    let state: SessionState = { status: "loading" };
    const listeners = new Set<() => void>();
    const session = {
      state: () => state,
      subscribe(listener: () => void) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    };
    const accountWipe = createAccountWipe({ storage, session, now: () => at });
    const wiped: string[] = [];
    accountWipe.onAccountWipe(async (id) => {
      wiped.push(id);
      await step?.(id);
    });
    const watch = accountWipe.watch();
    /** Someone signs in or out, or (the same person, another token) the token is refreshed. */
    const signIn = async (id: string | null, accessToken?: string) => {
      state = toState(id, accessToken);
      for (const listener of listeners) listener();
      await watch.settled();
    };
    await signIn(userId, token);
    return { ...accountWipe, wiped, signIn, close: watch.stop };
  }
  return {
    values,
    start,
    wait: (ms: number) => {
      at += ms;
    },
    lockKeychain: () => {
      writeFails = true;
    },
  };
}

/** Dani pressed delete and no answer came. */
async function sentWithNoAnswer() {
  const device = phone();
  const app = await device.start(DANI);
  await app.markSent(DANI);
  await app.markAnswer(DANI, "delete", noAnswer);
  return { device, app };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("The mark on the phone (B324)", () => {
  it('Given delete is pressed, then a mark "sent" with the user id is saved before the call, with no email or code in it', async () => {
    const device = phone();
    const app = await device.start(DANI, undefined, tokenMadeAt(T0 - 50 * MINUTE));

    const isSaved = await app.markSent(DANI);

    expect(isSaved).toBe(true);
    expect(await app.markOf(DANI)).toEqual({
      userId: DANI,
      state: "sent",
      tokenEndsAt: T0 + 10 * MINUTE,
      leftAt: null,
    });
    expect(JSON.parse(device.values.get(ACCOUNT_DELETE_KEY) ?? "[]")).toEqual([
      { userId: DANI, state: "sent", tokenEndsAt: T0 + 10 * MINUTE, leftAt: null },
    ]);
  });

  it("Given delete is pressed, when the mark can't be saved, then the flow is told so (it sends nothing)", async () => {
    const device = phone();
    const app = await device.start(DANI);
    device.lockKeychain();

    const isSaved = await app.markSent(DANI);

    expect(isSaved).toBe(false);
  });

  it.each([
    [409, "open_balance"],
    [409, "started_job"],
    // Said by the delete only for a live account: a deleted one answers 200 again (B323).
    [409, "no_login_email"],
    [422, "code_invalid"],
  ])(
    "Given a 409 or 422 (%i %s), then the mark goes and nothing is wiped",
    async (status, code) => {
      const app = await phone().start(DANI);
      await app.markSent(DANI);
      const before = await app.markOf(DANI);

      await app.markAnswer(DANI, "delete", fail(status, code));

      expect(before?.state).toBe("sent");
      expect(await app.markOf(DANI)).toBeNull();
      expect(app.wiped).toEqual([]);
    },
  );

  it.each([
    [401, "unauthorized"],
    [429, "rate_limited"],
    [400, "validation_failed"],
  ])(
    "Given a 401, 429 or another 4xx (%i %s), then the mark is as it was before that send: gone after a first send, kept after one with no answer",
    async (status, code) => {
      const first = await phone().start(DANI);
      await first.markSent(DANI);
      const { device, app: second } = await sentWithNoAnswer();
      const before = await second.markOf(DANI);
      device.wait(MINUTE);
      await second.markSent(DANI);

      await first.markAnswer(DANI, "delete", fail(status, code));
      await second.markAnswer(DANI, "delete", fail(status, code));

      expect(await first.markOf(DANI)).toBeNull();
      expect(before?.state).toBe("sent");
      expect(await second.markOf(DANI)).toEqual(before);
    },
  );

  it.each([
    ["no answer", noAnswer],
    ["a 5xx", fail(503, "database_busy")],
  ])('Given %s, then the mark stays "sent"', async (_, answer) => {
    const app = await phone().start(DANI);
    await app.markSent(DANI);

    await app.markAnswer(DANI, "delete", answer);

    expect(await app.markOf(DANI)).toMatchObject({ state: "sent" });
    expect(app.wiped).toEqual([]);
  });

  it('Given a 200, then the mark is "deleted" before the wipe starts, and goes only when the wipe worked', async () => {
    const device = phone();
    const during: unknown[] = [];
    let isLocked = true;
    const app = await device.start(DANI, async () => {
      during.push(JSON.parse(device.values.get(ACCOUNT_DELETE_KEY) ?? "null"));
      if (isLocked) throw new Error("keychain locked");
    });
    await app.markSent(DANI);

    await app.markAnswer(DANI, "delete", deleted);
    await app.wipe(DANI);
    const afterFailed = await app.markOf(DANI);
    isLocked = false;
    await app.wipe(DANI);

    expect(during[0]).toMatchObject([{ userId: DANI, state: "deleted" }]);
    expect(afterFailed?.state).toBe("deleted");
    expect(await app.markOf(DANI)).toBeNull();
    expect(app.wiped).toEqual([DANI, DANI]);
  });

  it("Given a mark \"deleted\", when the app starts, then that person's saved actions, photos and export file are wiped and no one else's", async () => {
    const device = phone();
    const before = await device.start(DANI);
    await before.markSent(DANI);
    await before.markAnswer(DANI, "delete", deleted);
    // The app crashed here, before the wipe.
    before.close();

    const signedOut = await device.start(null);
    const mark = await signedOut.markOf(DANI);
    const next = await device.start(MIKE);

    expect(signedOut.wiped).toEqual([DANI]);
    expect(mark).toBeNull();
    expect(next.wiped).toEqual([]);
  });

  it('Given a mark "deleted" and a wipe that fails, when the app starts again with Mike signed in, then Dani\'s wipe is tried again', async () => {
    const device = phone();
    const locked = async () => {
      throw new Error("keychain locked");
    };
    const before = await device.start(DANI);
    await before.markSent(DANI);
    await before.markAnswer(DANI, "delete", deleted);
    before.close();
    const failed = await device.start(null, locked);
    failed.close();

    const next = await device.start(MIKE);

    expect(failed.wiped).toEqual([DANI]);
    expect(next.wiped).toEqual([DANI]);
    expect(await next.markOf(DANI)).toBeNull();
  });

  it('Given a mark "sent", when a code request answers 202, then the mark goes; when it answers `no_login_email`, then the mark is "deleted"', async () => {
    const { app: alive } = await sentWithNoAnswer();
    const { app: gone } = await sentWithNoAnswer();

    await alive.markAnswer(DANI, "code", codeSent);
    await gone.markAnswer(DANI, "code", fail(409, "no_login_email"));

    expect(await alive.markOf(DANI)).toBeNull();
    expect(await gone.markOf(DANI)).toMatchObject({ state: "deleted" });
  });

  it("Given no mark, when a code request answers `no_login_email`, then no mark is made and nothing is wiped", async () => {
    const device = phone();
    const app = await device.start(DANI);

    await app.markAnswer(DANI, "code", fail(409, "no_login_email"));
    app.close();
    const next = await device.start(null);

    // Only a delete that was sent can owe a wipe: this account may never have had an email.
    expect(await next.markOf(DANI)).toBeNull();
    expect(next.wiped).toEqual([]);
    await next.markSent(DANI);
    expect(await next.markOf(DANI)).not.toBeNull();
  });

  it('Given a mark "sent", when the session ends, then nothing is wiped yet, also when Mike logs in', async () => {
    const { device, app } = await sentWithNoAnswer();
    device.wait(MINUTE);

    await app.signIn(null);
    await app.signIn(MIKE);

    expect(app.wiped).toEqual([]);
    expect(await app.markOf(DANI)).toEqual({
      userId: DANI,
      state: "sent",
      tokenEndsAt: null,
      leftAt: T0 + MINUTE,
    });
  });

  it.each(["at once", "after an app start"])(
    'Given a mark "sent" and the session ended, when the same person logs in again (%s), then the mark goes and nothing is wiped',
    async (when) => {
      const { device, app } = await sentWithNoAnswer();
      await app.signIn(null);
      const before = await app.markOf(DANI);
      let current = app;
      if (when === "after an app start") {
        app.close();
        current = await device.start(null);
      }

      await current.signIn(DANI);

      expect(before?.state).toBe("sent");
      expect(await current.markOf(DANI)).toBeNull();
      expect(current.wiped).toEqual([]);
    },
  );

  it.each([null, MIKE])(
    'Given a mark "sent" and the session ended 7 days ago or more, when the app starts (signed in: %s), then they are wiped as for "deleted"; 1 minute under 7 days, they stay',
    async (signedIn) => {
      const { device, app } = await sentWithNoAnswer();
      // The 7 days count from the session's end, not from the send.
      device.wait(DAY);
      await app.signIn(null);
      app.close();

      device.wait(7 * DAY - MINUTE);
      const early = await device.start(signedIn);
      const markEarly = await early.markOf(DANI);
      early.close();
      device.wait(MINUTE);
      const late = await device.start(signedIn);

      expect(early.wiped).toEqual([]);
      expect(markEarly?.state).toBe("sent");
      expect(late.wiped).toEqual([DANI]);
      expect(await late.markOf(DANI)).toBeNull();
    },
  );

  it('Given a mark "sent", when the app starts with that person still signed in, then nothing is wiped', async () => {
    const { device, app } = await sentWithNoAnswer();
    app.close();
    device.wait(8 * DAY);

    const next = await device.start(DANI);

    expect(next.wiped).toEqual([]);
    // Still not known: only a code request, the delete or a new log in can tell.
    expect(await next.markOf(DANI)).toMatchObject({ state: "sent", leftAt: null });
  });

  /** Dani's delete got no answer; her token of that send is 50 minutes old, on the server's clock. */
  async function sentWithToken(clockOff = 0) {
    const device = phone(clockOff);
    const app = await device.start(DANI, undefined, tokenMadeAt(T0 - 50 * MINUTE));
    await app.markSent(DANI);
    await app.markAnswer(DANI, "delete", noAnswer);
    return { device, app };
  }
  /** When that token ends, on the server's clock. */
  const ENDS = T0 + 10 * MINUTE;

  it.each([
    ["while the app runs", "right", 0],
    ["at app start", "right", 0],
    ["while the app runs", "20 minutes behind", -20 * MINUTE],
    ["while the app runs", "3 days ahead", 3 * DAY],
  ])(
    "Given a mark \"sent\", when that person's token was made 5 minutes or more after the end of the token of the send (%s, the phone's clock is %s), then the mark goes and nothing is wiped",
    async (when, _, clockOff) => {
      const { device, app } = await sentWithToken(clockOff);
      device.wait(15 * MINUTE);
      const refreshed = tokenMadeAt(ENDS + 5 * MINUTE);
      const before = await app.markOf(DANI);

      let current = app;
      if (when === "at app start") {
        app.close();
        current = await device.start(DANI, undefined, refreshed);
      } else {
        await app.signIn(DANI, refreshed);
      }
      const after = await current.markOf(DANI);
      // The session ends for good: nothing is owed any more.
      await current.signIn(null);
      current.close();
      device.wait(8 * DAY);
      const next = await device.start(null);

      expect(before?.state).toBe("sent");
      expect(after).toBeNull();
      expect(current.wiped).toEqual([]);
      expect(next.wiped).toEqual([]);
    },
  );

  it.each([
    ["from before the send", T0 - MINUTE, 0],
    // Made on the way out, or while the delete was still landing: the account may be gone.
    ["made with the send", T0, 0],
    ["made with the send, and the phone's clock is 20 minutes behind", T0, -20 * MINUTE],
    ["made with the send, and the phone's clock is 3 days ahead", T0, 3 * DAY],
    ["made when the token of the send ended", ENDS, 0],
    ["made under 5 minutes after that end", ENDS + 5 * MINUTE - 1000, 0],
  ])(
    'Given a mark "sent", when the token of that person is one %s, then the mark stays "sent"',
    async (_, madeAt, clockOff) => {
      const { device, app } = await sentWithToken(clockOff);
      device.wait(HOUR);

      await app.signIn(DANI, tokenMadeAt(madeAt));

      expect(await app.markOf(DANI)).toEqual({
        userId: DANI,
        state: "sent",
        tokenEndsAt: ENDS,
        leftAt: null,
      });
      expect(app.wiped).toEqual([]);
    },
  );

  it('Given a mark "sent" and the session looked ended for a moment, when the same token comes back, then the mark stays "sent", nothing is wiped after 7 days, and a refresh made with the send proves nothing', async () => {
    const { device, app } = await sentWithToken();
    await app.signIn(null);
    const left = await app.markOf(DANI);

    await app.signIn(DANI, tokenMadeAt(T0 - 50 * MINUTE));
    const back = await app.markOf(DANI);
    await app.signIn(DANI, tokenMadeAt(T0));
    const refreshed = await app.markOf(DANI);
    app.close();
    device.wait(8 * DAY);
    const next = await device.start(DANI, undefined, tokenMadeAt(T0));

    const stillSent = { userId: DANI, state: "sent", tokenEndsAt: ENDS, leftAt: null };
    expect(left?.leftAt).toBe(T0);
    expect(back).toEqual(stillSent);
    expect(refreshed).toEqual(stillSent);
    expect(next.wiped).toEqual([]);
  });

  it('Given a mark "sent" and the session ended, when that person logs in again with a new token, then the mark goes', async () => {
    const { app } = await sentWithToken();
    await app.signIn(null);

    await app.signIn(DANI, tokenMadeAt(T0 + MINUTE));

    expect(await app.markOf(DANI)).toBeNull();
  });

  it.each(["the token of the send", "the new token"])(
    'Given a mark "sent", when %s can\'t be read, then the mark stays "sent"',
    async (which) => {
      const { device, app } =
        which === "the new token" ? await sentWithToken() : await sentWithNoAnswer();
      device.wait(DAY);

      await app.signIn(DANI, which === "the new token" ? "new-token" : tokenMadeAt(T0 + DAY));

      expect(await app.markOf(DANI)).toMatchObject({ state: "sent", leftAt: null });
    },
  );

  it.each([null, MIKE])(
    'Given a mark "sent" with no end of session on it (the app was killed), when the app starts and that person is not signed in (signed in: %s), then the 7 days start now',
    async (signedIn) => {
      const { device, app } = await sentWithNoAnswer();
      app.close();
      device.wait(30 * DAY);

      const next = await device.start(signedIn);
      const mark = await next.markOf(DANI);
      next.close();
      device.wait(7 * DAY - MINUTE);
      const early = await device.start(signedIn);
      early.close();
      device.wait(MINUTE);
      const late = await device.start(signedIn);

      expect(mark).toEqual({
        userId: DANI,
        state: "sent",
        tokenEndsAt: null,
        leftAt: T0 + 30 * DAY,
      });
      expect(next.wiped).toEqual([]);
      expect(early.wiped).toEqual([]);
      expect(late.wiped).toEqual([DANI]);
    },
  );

  it('Given a mark "sent" and the phone\'s clock was 30 days ahead when the session ended, when the clock is right again, then the 7 days start then', async () => {
    const { device, app } = await sentWithNoAnswer();
    device.wait(30 * DAY);
    await app.signIn(null);
    app.close();
    device.wait(-30 * DAY);

    const next = await device.start(null);
    const mark = await next.markOf(DANI);
    next.close();
    device.wait(7 * DAY);
    const late = await device.start(null);

    expect(mark?.leftAt).toBe(T0);
    expect(next.wiped).toEqual([]);
    expect(late.wiped).toEqual([DANI]);
  });

  it("Given a second send after one with no answer, when the session ends before its 401 lands, then the mark is back with the end of that session on it", async () => {
    const { device, app } = await sentWithNoAnswer();
    await app.markSent(DANI);
    device.wait(MINUTE);
    await app.signIn(null);

    await app.markAnswer(DANI, "delete", fail(401, "unauthorized"));

    expect(await app.markOf(DANI)).toMatchObject({ state: "sent", leftAt: T0 + MINUTE });
  });

  it("Given a second send after one with no answer, when Dani logged in again before its 401 lands, then the mark does not come back", async () => {
    const { app } = await sentWithNoAnswer();
    await app.markSent(DANI);
    await app.signIn(null);
    await app.signIn(DANI);

    await app.markAnswer(DANI, "delete", fail(401, "unauthorized"));

    expect(await app.markOf(DANI)).toBeNull();
  });

  it("Given Dani's delete is on its way, when Mike is signed in and the 200 lands, then Dani's own mark is \"deleted\" and the next app start wipes only Dani's", async () => {
    const device = phone();
    const app = await device.start(DANI);
    await app.markSent(DANI);
    await app.signIn(null);
    await app.signIn(MIKE);

    await app.markAnswer(DANI, "delete", deleted);
    const wipedNow = [...app.wiped];
    app.close();
    const next = await device.start(MIKE);

    expect(wipedNow).not.toContain(MIKE);
    expect(next.wiped).toEqual([DANI]);
    expect(await next.markOf(MIKE)).toBeNull();
  });
});

describe("The wipe (B324)", () => {
  it("Given the wipe worked and the mark is gone, then the account still counts as deleted until the app closes, and no one else's does", async () => {
    const device = phone();
    const app = await device.start(DANI);
    const before = await app.isDeleted(DANI);
    await app.markSent(DANI);
    const sent = await app.isDeleted(DANI);
    await app.markAnswer(DANI, "delete", deleted);
    await app.wipe(DANI);

    expect([before, sent]).toEqual([false, false]);
    expect(await app.markOf(DANI)).toBeNull();
    expect(await app.isDeleted(DANI)).toBe(true);
    expect(await app.isDeleted(MIKE)).toBe(false);
  });

  it("Given a wipe owed from before, when the app start ran it with that person still signed in, then the account counts as deleted", async () => {
    const { app, device } = await sentWithNoAnswer();
    await app.markAnswer(DANI, "code", fail(409, "no_login_email"));
    app.close();

    const next = await device.start(DANI);

    expect(next.wiped).toEqual([DANI]);
    expect(await next.markOf(DANI)).toBeNull();
    expect(await next.isDeleted(DANI)).toBe(true);
  });

  it("Given the 200 landed and the phone's storage is locked, then the account counts as deleted all the same", async () => {
    const device = phone();
    const app = await device.start(DANI);
    await app.markSent(DANI);
    device.lockKeychain();

    await app.markAnswer(DANI, "delete", deleted).catch(() => undefined);

    expect(await app.isDeleted(DANI)).toBe(true);
  });

  it("Given the delete answers 200, then every step runs with this person's id, also when one fails", async () => {
    const app = await phone().start(DANI, async () => {
      throw new Error("keychain locked");
    });
    const alsoWiped: string[] = [];
    app.onAccountWipe(async (id) => {
      alsoWiped.push(id);
    });

    await app.wipe(DANI);

    expect(app.wiped).toEqual([DANI]);
    expect(alsoWiped).toEqual([DANI]);
  });

  it("Given the delete answered 200, when the wipe takes over 5 seconds, then it no longer holds the log out and the mark stays", async () => {
    vi.useFakeTimers();
    const app = await phone().start(DANI, () => new Promise<void>(() => undefined));
    await app.markSent(DANI);
    await app.markAnswer(DANI, "delete", deleted);
    let isOver = false;

    const wiping = app.wipe(DANI).then(() => {
      isOver = true;
    });
    await vi.advanceTimersByTimeAsync(4_900);
    const overEarly = isOver;
    await vi.advanceTimersByTimeAsync(200);
    await wiping;

    expect(app.wiped).toEqual([DANI]);
    expect(overEarly).toBe(false);
    expect(await app.markOf(DANI)).toMatchObject({ state: "deleted" });
  });
});
