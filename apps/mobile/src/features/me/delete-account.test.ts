// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (B324, the lines marked [P]): what the
// delete screen says and does on the phone, over a fake API that keeps accounts as apps/api does
// (B323, B391). The shared steps have their own tests (packages/shared/src/auth); the mark and the
// wipe theirs (shell/account-wipe.test.ts, tech-job/account-wipe.test.ts).
// Assumed: `createDeleteAccount(deps)` answers one `view()` in words. `press` is the red button of
// the step on screen. Route files and screens don't load in node: they are read from disk.
import {
  type AccountDeletion,
  type AccountDeletionBusiness,
  type ApiClient,
  type ApiResult,
  deleteMyAccount,
  getAccountDeletion,
  type RouteContract,
  requestAccountDeletionCode,
  type SessionState,
} from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { en } from "../../i18n/en";
import type { AllUnsent, UnsentSource } from "../shell";
import { createDeleteAccount, type DeleteAccountView } from "./delete-account";
import { meLinks } from "./me-links";
import { yourDataRows } from "./my-data";

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const appDir = new URL("../../app/", import.meta.url);
const meDir = new URL("./", import.meta.url);
/** The file's text; a file that is not there yet is empty. */
const read = (path: string, dir: URL) => {
  const url = new URL(path, dir);
  return fs.existsSync(url) ? fs.readFileSync(url, "utf8") : "";
};

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const BRIGHT_HOME = "0193b6a0-7c00-7000-8000-00000000000a";
const FAST_FIX = "0193b6a0-7c00-7000-8000-00000000000b";
const EMAIL = "dani@example.com";
const CODE = "482917";
const T0 = Date.parse("2026-12-22T15:00:00Z");

const READ = getAccountDeletion.id;
const SEND = requestAccountDeletionCode.id;
const DELETE = deleteMyAccount.id;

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

const business = (parts: Partial<AccountDeletionBusiness> = {}): AccountDeletionBusiness => ({
  businessId: BRIGHT_HOME,
  name: "Bright Home",
  closes: false,
  balances: [],
  startedJobs: 0,
  ...parts,
});
const daniOwes = (balanceCents: number) => ({ techId: DANI, techName: "Dani", balanceCents });
const mikeIsOwed = (balanceCents: number) => ({ techId: MIKE, techName: "Mike", balanceCents });

const nothing: AllUnsent = {
  waiting: { moves: 0, closes: 0, photos: 0 },
  refused: { moves: 0, closes: 0, photos: 0 },
  broken: false,
};
const waiting = (parts: Partial<AllUnsent["waiting"]>): AllUnsent => ({
  ...nothing,
  waiting: { ...nothing.waiting, ...parts },
});

/** One account as the API keeps it, and every call and step of the phone in the order they ran. */
function fakePhone(options: { businesses?: AccountDeletionBusiness[]; unsent?: AllUnsent } = {}) {
  const seen: string[] = [];
  const calls: { id: string; input: Record<string, unknown> }[] = [];
  const planned = new Map<string, Answer>();
  const holds = new Map<string, Promise<void>>();
  let businesses = options.businesses ?? [business()];
  let isDeleted = false;
  let codesSent = 0;
  let at = T0;
  let state: SessionState = {
    status: "signed_in",
    session: { accessToken: "token-dani", userId: DANI },
  };

  const work = (id: string, code: unknown): Answer => {
    const isOpen = businesses.some((one) => one.balances.length > 0 || one.startedJobs > 0);
    if (id === READ) {
      return { ok: true, value: { canDelete: !isOpen, businesses } satisfies AccountDeletion };
    }
    if (id === SEND) {
      if (isDeleted) return fail(409, "no_login_email");
      codesSent += 1;
      return { ok: true, value: { resendAfterSeconds: 30, expiresInSeconds: 600 } };
    }
    if (id !== DELETE) throw new Error(`the delete screen never calls ${id}`);
    if (!isDeleted && (code !== CODE || codesSent === 0)) return fail(422, "code_invalid");
    if (isOpen) return fail(409, "open_balance");
    isDeleted = true;
    businesses = [];
    return {
      ok: true,
      value: { deletedAt: "2026-12-22T15:05:00.000Z", closedBusinessIds: [] },
    };
  };
  const api = {
    call: (async (route: RouteContract, input: Record<string, unknown>) => {
      calls.push({ id: route.id, input });
      seen.push(route.id);
      const answer =
        planned.get(route.id) ?? work(route.id, (input.body as { code?: unknown })?.code);
      planned.delete(route.id);
      await holds.get(route.id);
      if (answer.ok) return { ok: true, value: route.response.schema?.parse(answer.value) };
      const isCommon = [undefined, 401, 500].includes(answer.status);
      const isListed = route.errors?.some(
        (one) => one.status === answer.status && one.code === answer.error.code,
      );
      if (!isCommon && !isListed) throw new Error(`${route.id} never answers this`);
      return answer;
    }) as ApiClient["call"],
  };

  let unsent: AllUnsent | "locked" = options.unsent ?? nothing;
  const source: UnsentSource = {
    read: async () => (unsent === "locked" ? nothing.waiting : unsent.waiting),
    drop: async () => {
      seen.push("dropped");
    },
    // Only the sign out tidies (B578): a deleted account's folder goes whole.
    tidy: async () => {
      seen.push("tidied");
    },
    readAll: async () => {
      if (unsent === "locked") throw new Error("keychain locked");
      return unsent;
    },
  };
  let current: UnsentSource | null = source;
  let canSaveMark = true;
  const accountWipe = {
    markSent: vi.fn(async (userId: string) => {
      seen.push(`mark ${userId}`);
      return canSaveMark;
    }),
    markAnswer: vi.fn(async (userId: string, call: "code" | "delete", answer: Answer) => {
      seen.push(`${call} answer ${answer.ok ? "ok" : answer.error.code} for ${userId}`);
    }),
    // As account-wipe.ts keeps it: a wipe is owed after a 200, or a code request that finds no
    // email once a delete was sent (its own rules: shell/account-wipe.test.ts).
    markOf: vi.fn(async (userId: string) => {
      const sent = seen.includes(`mark ${userId}`);
      const isDeletedNow =
        seen.includes(`delete answer ok for ${userId}`) ||
        (sent && seen.includes(`code answer no_login_email for ${userId}`));
      if (!sent) return null;
      const state = isDeletedNow ? ("deleted" as const) : ("sent" as const);
      return { userId, state, tokenEndsAt: null, leftAt: null };
    }),
    wipe: vi.fn(async (userId: string) => {
      seen.push(`wipe ${userId}`);
    }),
  };
  const logOut = vi.fn(async () => {
    seen.push("log out");
    state = { status: "signed_out" };
  });
  const onClose = vi.fn();
  const flow = createDeleteAccount({
    api,
    userId: DANI,
    email: () => EMAIL,
    session: { state: () => state },
    unsent: () => current,
    accountWipe,
    logOut,
    onClose,
    now: () => new Date(at),
  });
  return {
    flow,
    calls,
    seen,
    accountWipe,
    logOut,
    onClose,
    count: (id: string) => calls.filter((one) => one.id === id).length,
    plan: (id: string, answer: Answer) => void planned.set(id, answer),
    hold(id: string) {
      let release: () => void = () => undefined;
      holds.set(
        id,
        new Promise<void>((resolve) => {
          release = resolve;
        }),
      );
      return () => {
        holds.delete(id);
        release();
      };
    },
    setUnsent: (next: AllUnsent | "locked") => {
      unsent = next;
    },
    setSource: (isSet: boolean) => {
      current = isSet ? source : null;
    },
    setCanSaveMark: (can: boolean) => {
      canSaveMark = can;
    },
    /** Dani's session ends; someone else, or no one, is signed in. */
    signIn: (userId: string | null) => {
      state = userId
        ? { status: "signed_in", session: { accessToken: `token-${userId}`, userId } }
        : { status: "signed_out" };
    },
    signedIn: () => (state.status === "signed_in" ? state.session.userId : null),
    wait: (seconds: number) => {
      at += seconds * 1000;
    },
  };
}
type Phone = ReturnType<typeof fakePhone>;

async function opened(options?: Parameters<typeof fakePhone>[0]) {
  const phone = fakePhone(options);
  await phone.flow.open();
  return phone;
}
async function askCode({ flow }: Phone) {
  flow.typeWord("DELETE");
  await flow.press();
}
async function atCode(options?: Parameters<typeof fakePhone>[0]) {
  const phone = await opened(options);
  await askCode(phone);
  phone.flow.typeCode(CODE);
  return phone;
}

/** Every word on the screen, one part per line. */
const partsOf = (view: DeleteAccountView): string[] =>
  [
    view.title,
    view.body,
    ...view.lines,
    ...(view.unsent ? [...view.unsent.lines, view.unsent.keep, view.unsent.drop] : []),
    view.field?.label,
    view.hint,
    view.code?.sentTo,
    view.code?.resend.label,
    view.button?.label,
    view.message,
    view.tryAgain,
    view.logOut,
  ].filter((part): part is string => typeof part === "string" && part !== "");
const textOf = ({ flow }: Phone) => partsOf(flow.view()).join("\n");
const canGoOn = ({ flow }: Phone) => flow.view().field !== null && flow.view().button !== null;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Find it (B324)", () => {
  it('Given Dani is logged in, when the Me tab shows, then it has an "Account" row that opens the login rows with "Download my data" and "Delete my account" below them', () => {
    const link = meLinks.find((one) => one.label === "Account");
    const rows = yourDataRows();
    const screen = read("screens/LoginSecurityScreen.tsx", meDir);
    const layout = read("_layout.tsx", appDir);
    const signedIn = layout.slice(layout.indexOf('guard={screen === "tabs"}'));

    expect(link?.href).toBe("/login-security");
    expect(rows.map((row) => [row.key, row.label, row.danger])).toEqual([
      ["download", "Download my data", false],
      ["delete", "Delete my account", true],
    ]);
    expect(screen.indexOf("<YourDataCard")).toBeGreaterThan(screen.indexOf("view.rows.map"));
    expect(read("delete-account.tsx", appDir)).toMatch(/features\/me/);
    expect(signedIn).toMatch(/name="delete-account" options=\{\{ presentation: "modal"/);
  });
});

describe("What is erased and what blocks (B324)", () => {
  it('Given Dani has nothing open, when delete opens, then it says that login, name, email and phone go, that it can\'t be undone, that money lines stay as "Removed person", and that data can be downloaded first', async () => {
    const phone = await opened();

    const text = textOf(phone);
    expect(phone.flow.view().title).toBe("Delete your account?");
    expect(text).toMatch(/login, name, email and phone/i);
    expect(text).toMatch(/can(no|')t be undone/i);
    expect(text).toMatch(/money lines.*Removed person/i);
    expect(text).toMatch(/download/i);
    expect(phone.flow.view().field).toEqual({ label: "Type DELETE to confirm", value: "" });
    expect(phone.flow.view().button?.label).toBe("Delete my account");
    // Under the field: the press sends an email.
    expect(text).toMatch(/email.*code|code.*email/i);
  });

  it('Given nothing blocks, when delete opens, then each listed business has its own line "$0.00 open in Bright Home"; while something blocks, no $0.00 line shows', async () => {
    const fastFix = { businessId: FAST_FIX, name: "Fast Fix" };
    const clear = await opened({ businesses: [business(), business(fastFix)] });
    const blocked = await opened({
      businesses: [business(), business({ ...fastFix, balances: [daniOwes(-4_000)] })],
    });

    const lines = clear.flow.view().lines;
    expect(lines).toContain("$0.00 open in Bright Home");
    expect(lines).toContain("$0.00 open in Fast Fix");
    expect(textOf(blocked)).toContain("$40.00");
    expect(textOf(blocked)).not.toMatch(/\$0\.00/);
  });

  it("Given Avi is the sole owner of Bright Home, when delete opens, then it says that Bright Home closes, its techs lose access, and its jobs, customers and money records are kept, not erased, and no one can open them; it promises no days to undo it", async () => {
    const phone = await opened({ businesses: [business({ closes: true })] });

    const text = textOf(phone);
    expect(text).toMatch(/Bright Home.*closes/i);
    expect(text).toMatch(/techs lose access/i);
    expect(text).toMatch(/jobs, customers and money records are kept, not erased/i);
    expect(text).toMatch(/no one can open them/i);
    expect(text).not.toMatch(/\bdays?\b|change your mind/i);
    expect(canGoOn(phone)).toBe(true);
  });

  it("Given Avi has a co-owner, when delete opens, then no line says that the business closes", async () => {
    const phone = await opened({ businesses: [business({ closes: false })] });

    expect(textOf(phone)).toContain("Bright Home");
    expect(textOf(phone)).not.toMatch(/closes|lose access/i);
  });

  it('Given Dani owes $310 and Mike is owed $85, when Avi opens delete, then "Dani owes $310.00" and "Mike is owed $85.00" come first and there is no DELETE field or delete button', async () => {
    const phone = await opened({
      businesses: [business({ closes: true, balances: [daniOwes(-31_000), mikeIsOwed(8_500)] })],
    });

    const { lines, field, button } = phone.flow.view();
    expect(lines[0]).toContain("Dani owes $310.00");
    expect(lines[1]).toContain("Mike is owed $85.00");
    expect(field).toBeNull();
    expect(button).toBeNull();
  });

  it("Given Dani owes Bright Home $40 and another business owes her $85, when she opens delete, then each shows on its own line with the business name, never added up", async () => {
    const phone = await opened({
      businesses: [
        business({ balances: [daniOwes(-4_000)] }),
        business({ businessId: FAST_FIX, name: "Fast Fix", balances: [daniOwes(8_500)] }),
      ],
    });

    const { lines } = phone.flow.view();
    expect(lines[0]).toMatch(/owe.*\$40\.00.*Bright Home|Bright Home.*owe.*\$40\.00/);
    expect(lines[1]).toMatch(/owe.*\$85\.00.*Fast Fix|Fast Fix.*owe.*\$85\.00/);
    // Not $45.00 and not $125.00.
    expect(textOf(phone).match(/\$[\d.,]+/g)).toEqual(["$40.00", "$85.00"]);
  });

  it('Given a balance of a removed person, when it is listed, then its name reads "Removed person"', async () => {
    const phone = await opened({
      businesses: [
        business({
          closes: true,
          balances: [{ techId: MIKE, techName: null, balanceCents: -1_200 }],
        }),
      ],
    });

    expect(phone.flow.view().lines[0]).toContain("Removed person owes $12.00");
  });

  it("Given a job on the way or arrived blocks, when delete opens, then a line names the business and how many jobs, after the balances, and there is no delete button", async () => {
    const phone = await opened({
      businesses: [
        business({ startedJobs: 2 }),
        business({ businessId: FAST_FIX, name: "Fast Fix", balances: [daniOwes(-4_000)] }),
      ],
    });

    const { lines, field, button } = phone.flow.view();
    expect(lines[0]).toContain("$40.00");
    expect(lines[1]).toMatch(/2.*jobs/);
    expect(lines[1]).toContain("Bright Home");
    expect(field).toBeNull();
    expect(button).toBeNull();
  });

  it("Given a person with no business, when delete opens, then no business line and no $0.00 line shows, and they can go on", async () => {
    const phone = await opened({ businesses: [] });

    expect(textOf(phone)).toMatch(/login, name, email and phone/i);
    expect(textOf(phone)).not.toMatch(/\$|open in|closes/);
    await askCode(phone);
    expect(phone.flow.view().code).not.toBeNull();
  });

  it.each([
    ["no network", noAnswer],
    ["a busy database", fail(503, "database_busy")],
  ])(
    "Given the read fails or there is no network (%s), when delete opens, then it says so with Try again and there is no delete button",
    async (_, answer) => {
      const phone = fakePhone();
      phone.plan(READ, answer);

      await phone.flow.open();
      const failed = phone.flow.view();
      await phone.flow.tryAgain();

      expect(failed.message).toBeTruthy();
      expect(failed.tryAgain).toBe("Try again");
      expect(failed.field).toBeNull();
      expect(failed.button).toBeNull();
      expect(canGoOn(phone)).toBe(true);
    },
  );
});

describe("Permissions (B324)", () => {
  it("Given Dani is a tech, when delete opens, then only her own balance shows", async () => {
    // The API lists only the caller's own balance in a business that does not close.
    const phone = await opened({ businesses: [business({ balances: [daniOwes(-4_000)] })] });

    expect(textOf(phone).match(/\$[\d.,]+/g)).toEqual(["$40.00"]);
    expect(phone.calls).toEqual([{ id: READ, input: {} }]);
  });
});

describe("What the answers say (B324)", () => {
  const LOG_OUT = "This account has no login email. If you just deleted it, log out.";

  it.each([
    ["rate_limited", fail(429, "rate_limited"), "Too many codes. Try again later."],
    ["email_unavailable", fail(503, "email_unavailable"), /code/i],
    ["no network", noAnswer, /code/i],
  ])("Given the send answers %s, then its message shows", async (_, answer, message) => {
    const phone = await opened();
    phone.plan(SEND, answer);

    await askCode(phone);

    expect(phone.flow.view().message).toMatch(message);
    expect(phone.flow.view().field?.value).toBe("DELETE");
  });

  it.each([SEND, DELETE])(
    "Given %s answers `no_login_email`, then the message shows with Log out and no Try again",
    async (route) => {
      const phone = await opened();
      phone.plan(route, fail(409, "no_login_email"));

      await askCode(phone);
      phone.flow.typeCode(CODE);
      if (route === DELETE) await phone.flow.press();

      expect(phone.flow.view()).toMatchObject({
        message: LOG_OUT,
        logOut: "Log out",
        tryAgain: null,
      });
    },
  );

  it.each([
    [fail(422, "code_invalid"), "That code didn't work. Ask for a new one."],
    [fail(429, "rate_limited"), "Too many tries. Wait a few minutes, then try again."],
  ])("Given the delete is refused, then its message shows", async (answer, message) => {
    const phone = await atCode();
    phone.plan(DELETE, answer);

    await phone.flow.press();

    expect(phone.flow.view().message).toBe(message);
    expect(phone.logOut).not.toHaveBeenCalled();
  });

  it("Given the code step, then it names the login email and the wait before a new code", async () => {
    const phone = await atCode();
    phone.wait(6);

    const early = phone.flow.view().code;
    phone.wait(24);

    expect(early).toMatchObject({ digits: CODE, resend: { wait: "0:24" } });
    expect(early?.sentTo).toContain(`Sent to ${EMAIL}`);
    expect(phone.flow.view().code?.resend.wait).toBeNull();
  });

  it('Given the delete got no answer, then "We don\'t know yet if your account was deleted" shows and Try again is the main button', async () => {
    const phone = await atCode();
    phone.plan(DELETE, noAnswer);

    await phone.flow.press();

    expect(textOf(phone)).toContain("We don't know yet if your account was deleted");
    expect(phone.flow.view().button?.label).toBe("Try again");
    expect(phone.flow.view().code?.digits).toBe(CODE);
  });

  it("Given a delete with no answer, when the check before Try again fails, then it never says that nothing was sent", async () => {
    const phone = await atCode();
    phone.plan(DELETE, noAnswer);
    await phone.flow.press();
    phone.plan(READ, noAnswer);

    await phone.flow.press();

    expect(phone.count(DELETE)).toBe(1);
    expect(textOf(phone)).toContain("We don't know yet if your account was deleted");
    expect(phone.flow.view().message).toMatch(/couldn't check/i);
    expect(textOf(phone)).not.toMatch(/nothing was sent/i);
  });
});

describe("Download first (B324)", () => {
  it("Given no export was made, or it failed, when the person deletes, then nothing stops them", async () => {
    const phone = await atCode();

    await phone.flow.press();

    // The delete screen neither asks for an export nor knows of one.
    expect(phone.calls.map((one) => one.id)).toEqual([READ, SEND, READ, DELETE]);
    expect(phone.logOut).toHaveBeenCalledTimes(1);
  });
});

describe("Close and back (B324)", () => {
  it("Given the delete is on its way, when the person presses Cancel, Escape or back, then it stays open until the answer", async () => {
    const phone = await atCode();
    const release = phone.hold(DELETE);

    const deleting = phone.flow.press();
    await vi.waitFor(() => expect(phone.count(DELETE)).toBe(1));
    const canClose = phone.flow.view().canClose;
    const isClosed = phone.flow.close();
    release();
    await deleting;

    expect(canClose).toBe(false);
    expect(isClosed).toBe(false);
    expect(phone.logOut).toHaveBeenCalledTimes(1);
  });

  it("Given Cancel before any delete was sent, then nothing was deleted, and opening again starts at step 1 with empty fields", async () => {
    const phone = await atCode();

    const isClosed = phone.flow.close();
    await phone.flow.open();

    expect(isClosed).toBe(true);
    expect(phone.count(DELETE)).toBe(0);
    expect(phone.flow.view()).toMatchObject({ code: null, field: { value: "" } });
    await askCode(phone);
    expect(phone.flow.view().code?.digits).toBe("");
  });
});

describe("Whose answer is it (B324)", () => {
  // With no network, and after a restart: auth/log-out-offline.test.ts.
  it("Given the delete answers 200, then the phone logs out once, as the last step, and no one is signed in", async () => {
    const phone = await atCode();

    await phone.flow.press();

    // Welcome is the screen of no one signed in (auth/shell-screen.test.ts).
    expect(phone.signedIn()).toBeNull();
    expect(phone.logOut).toHaveBeenCalledTimes(1);
    expect(phone.seen.at(-1)).toBe("log out");
  });

  it.each([SEND, DELETE])(
    "Given Dani's code request or delete (%s) is on its way, when her session ends, Mike logs in and the answer lands, then nothing of Mike's is wiped and he stays signed in",
    async (route) => {
      const phone = await opened();
      if (route === DELETE) await askCode(phone);
      phone.flow.typeCode(CODE);
      const release = phone.hold(route);

      const pressing = route === DELETE ? phone.flow.press() : askCode(phone);
      await vi.waitFor(() => expect(phone.count(route)).toBe(1));
      phone.signIn(null);
      phone.signIn(MIKE);
      release();
      await pressing;
      const calls = phone.calls.length;
      phone.flow.typeCode(CODE);
      await phone.flow.press();

      expect(phone.signedIn()).toBe(MIKE);
      expect(phone.logOut).not.toHaveBeenCalled();
      expect(phone.seen).not.toContain(`wipe ${MIKE}`);
      // Nothing more goes out: it would carry Mike's token.
      expect(phone.calls).toHaveLength(calls);
      if (route === DELETE) {
        expect(phone.accountWipe.markAnswer).toHaveBeenLastCalledWith(
          DANI,
          "delete",
          expect.objectContaining({ ok: true }),
        );
      }
    },
  );

  it("Given Dani's wipe runs after the 200, when her session ends and Mike logs in before it is done, then the flow does not log Mike out", async () => {
    const phone = await atCode();
    phone.accountWipe.wipe.mockImplementation(async () => {
      phone.signIn(null);
      phone.signIn(MIKE);
    });

    await phone.flow.press();

    expect(phone.accountWipe.wipe).toHaveBeenCalledWith(DANI);
    expect(phone.logOut).not.toHaveBeenCalled();
    expect(phone.signedIn()).toBe(MIKE);
  });
});

describe("Unsent work on the phone (B324)", () => {
  it('Given 2 moves and 1 close wait to be sent, when delete opens, then they are named with "Keep my account" and "Delete and drop them", and no code can be asked for before the second is picked', async () => {
    const phone = await opened({ unsent: waiting({ moves: 2, closes: 1 }) });
    const { unsent } = phone.flow.view();

    await askCode(phone);
    const sentBefore = phone.count(SEND);
    await phone.flow.dropThem();
    await askCode(phone);

    expect(unsent?.lines.join(" ")).toContain("2 status moves and 1 closed job");
    expect(unsent).toMatchObject({ keep: "Keep my account", drop: "Delete and drop them" });
    expect(sentBefore).toBe(0);
    expect(phone.count(SEND)).toBe(1);
  });

  it('Given unsent work, when "Keep my account" is picked, then the screen closes and nothing is sent or dropped', async () => {
    const phone = await opened({ unsent: waiting({ closes: 1 }) });

    phone.flow.keep();

    expect(phone.onClose).toHaveBeenCalledTimes(1);
    expect(phone.seen).toEqual([READ]);
  });

  it('Given 1 close was refused, when delete opens, then it is named as "not accepted", apart from what waits, with the same two buttons', async () => {
    const refused = { moves: 0, closes: 1, photos: 0 };
    const alone = await opened({ unsent: { ...nothing, refused } });
    const both = await opened({ unsent: { ...waiting({ moves: 2 }), refused } });

    const lines = both.flow.view().unsent?.lines ?? [];
    const notAccepted = lines.filter((line) => line.includes("not accepted"));
    expect(notAccepted).toHaveLength(1);
    expect(notAccepted[0]).toContain("1 closed job");
    expect(notAccepted[0]).not.toContain("2 status moves");
    expect(lines.join(" ")).toContain("2 status moves");
    expect(alone.flow.view().unsent).toMatchObject({
      keep: "Keep my account",
      drop: "Delete and drop them",
    });
    expect(textOf(alone)).toContain("not accepted");
  });

  it.each(["can't be read", "has no source"])(
    "Given the saved list can't be read or its source is not set (%s), then it says so with Try again, and no code or delete is sent",
    async (why) => {
      const phone = fakePhone();
      if (why === "has no source") phone.setSource(false);
      else phone.setUnsent("locked");

      await phone.flow.open();
      await askCode(phone);
      const failed = phone.flow.view();
      const sent = phone.count(SEND) + phone.count(DELETE);
      phone.setSource(true);
      phone.setUnsent(nothing);
      await phone.flow.tryAgain();

      expect(failed.message).toBeTruthy();
      expect(failed.tryAgain).toBe("Try again");
      expect(canGoOn(phone)).toBe(true);
      expect(sent).toBe(0);
    },
  );

  it("Given the saved list is broken (read, but not a list), then it says that some changes can't be read and will be dropped, with the same two buttons", async () => {
    const phone = await opened({ unsent: { ...nothing, broken: true } });

    const { unsent } = phone.flow.view();
    expect(unsent?.lines.join(" ")).toMatch(/can't be read.*dropped/i);
    expect(unsent).toMatchObject({ keep: "Keep my account", drop: "Delete and drop them" });
  });

  it.each([
    ["refused", fail(422, "code_invalid")],
    ["with no network", noAnswer],
  ])(
    'Given "Delete and drop them", when the delete is refused or finds no network (%s), then the saved actions are all still there',
    async (_, answer) => {
      const phone = await opened({ unsent: waiting({ closes: 1 }) });
      await phone.flow.dropThem();
      await askCode(phone);
      phone.flow.typeCode(CODE);
      phone.plan(DELETE, answer);

      await phone.flow.press();

      expect(phone.count(DELETE)).toBe(1);
      expect(phone.seen).not.toContain("dropped");
      expect(phone.accountWipe.wipe).not.toHaveBeenCalled();
    },
  );

  it("Given the delete answers 200, then waiting and refused actions and kept photos of this person are gone before the log out", async () => {
    const phone = await opened({ unsent: waiting({ closes: 1, photos: 1 }) });
    await phone.flow.dropThem();
    await askCode(phone);
    phone.flow.typeCode(CODE);

    await phone.flow.press();

    expect(phone.seen.slice(-3)).toEqual([
      `delete answer ok for ${DANI}`,
      `wipe ${DANI}`,
      "log out",
    ]);
  });

  it("Given the delete answered 200, when the wipe fails, then the person is still logged out", async () => {
    const phone = await atCode();
    phone.accountWipe.wipe.mockRejectedValue(new Error("keychain locked"));

    await phone.flow.press();

    expect(phone.logOut).toHaveBeenCalledTimes(1);
    expect(phone.signedIn()).toBeNull();
  });

  it("Given an action is saved after the code was sent, when delete is pressed, then the warning shows again before anything is sent", async () => {
    const phone = await opened({ unsent: waiting({ closes: 1 }) });
    await phone.flow.dropThem();
    await askCode(phone);
    phone.flow.typeCode(CODE);
    phone.setUnsent(waiting({ closes: 2 }));

    await phone.flow.press();
    const warned = phone.flow.view().unsent;
    const sent = phone.count(DELETE);
    await phone.flow.dropThem();
    phone.flow.typeCode(CODE);
    await phone.flow.press();

    expect(warned?.lines.join(" ")).toContain("2 closed jobs");
    expect(sent).toBe(0);
    expect(phone.count(DELETE)).toBe(1);
  });
});

describe("The mark around the calls (B324)", () => {
  it('Given delete is pressed, then a mark "sent" with the user id is saved before the call; if it can\'t be saved, nothing is sent and Try again shows', async () => {
    const saved = await atCode();
    const refused = await atCode();
    refused.setCanSaveMark(false);

    await saved.flow.press();
    await refused.flow.press();
    const shown = refused.flow.view();
    refused.setCanSaveMark(true);
    await refused.flow.tryAgain();

    const order = saved.seen;
    expect(order).toContain(`mark ${DANI}`);
    expect(order.indexOf(`mark ${DANI}`)).toBeLessThan(order.indexOf(DELETE));
    expect(shown.message).toBeTruthy();
    expect(partsOf(shown)).toContain("Try again");
    expect(refused.count(DELETE)).toBe(1);
  });

  it('Given a mark "sent", when a code request answers `no_login_email`, then the mark is told and Log out wipes first', async () => {
    const phone = await atCode();
    phone.plan(DELETE, noAnswer);
    await phone.flow.press();
    phone.flow.close();
    await phone.flow.open();
    phone.plan(SEND, fail(409, "no_login_email"));
    await askCode(phone);

    await phone.flow.logOut();

    expect(phone.seen).toContain(`delete answer service_unavailable for ${DANI}`);
    expect(phone.seen.slice(-3)).toEqual([
      `code answer no_login_email for ${DANI}`,
      `wipe ${DANI}`,
      "log out",
    ]);
  });
});

describe("Log out with no wipe owed (B324)", () => {
  it.each([SEND, DELETE])(
    "Given %s answers `no_login_email` for a live account, when Log out is pressed, then nothing is wiped: a saved close still waits for its owner",
    async (route) => {
      const phone = await opened();
      phone.plan(route, fail(409, "no_login_email"));
      await askCode(phone);
      phone.flow.typeCode(CODE);
      if (route === DELETE) await phone.flow.press();

      await phone.flow.logOut();

      expect(phone.logOut).toHaveBeenCalledTimes(1);
      expect(phone.accountWipe.wipe).not.toHaveBeenCalled();
    },
  );
});

describe("Nothing is kept or logged (B324)", () => {
  it("Given any step or failure, then no log line, URL or saved value holds the code or the email", async () => {
    const lines: unknown[][] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...parts) => void lines.push(parts));
    }
    const phone = await atCode();
    phone.accountWipe.wipe.mockRejectedValue(new Error(`${CODE} ${EMAIL}`));
    for (const answer of [noAnswer, fail(429, "rate_limited"), fail(500, "internal_error")]) {
      phone.plan(DELETE, answer);
      await phone.flow.press();
    }

    await phone.flow.press();

    const marked = JSON.stringify([
      phone.accountWipe.markSent.mock.calls,
      phone.accountWipe.wipe.mock.calls,
    ]);
    const inUrls = phone.calls.map(({ input }) => ({ ...input, body: undefined }));
    expect(phone.count(DELETE)).toBe(4);
    for (const kept of [JSON.stringify(lines), marked, JSON.stringify(inUrls)]) {
      expect(kept).not.toContain(CODE);
      expect(kept).not.toContain(EMAIL);
    }
    expect(read("delete-account.tsx", appDir)).not.toMatch(/useLocalSearchParams|params/);
  });
});

describe("Words (B324)", () => {
  /** Every text of the app as a pattern: `{name}` stands for anything. */
  const patterns = Object.entries(en)
    // "{first} and {last}" alone would let any words with "and" pass.
    .filter(([key]) => key !== "me.signOutUnsent.join")
    .map(([, text]) => text)
    .flatMap((text) => (typeof text === "string" ? [text] : Object.values(text)))
    .map((text) => text.trim().replace(/[.*+?^$()|[\]\\]/g, "\\$&"))
    .map((text) => new RegExp(`^${text.replace(/\{\w+\}/g, "[\\s\\S]+")}$`));
  const TRADE = /\b(lock|locks|locksmiths?|lockouts?|keys?|rekey|plumb\w*|electric\w*|hvac)\b/i;

  it("Given every word on these screens, then it comes from `t()` and names no trade", async () => {
    const screens = [
      await opened(),
      await opened({ businesses: [business({ closes: true, balances: [daniOwes(-4_000)] })] }),
      await opened({ businesses: [business({ startedJobs: 1 })] }),
      await opened({ unsent: { ...waiting({ moves: 1, photos: 2 }), broken: true } }),
      await atCode(),
    ];
    const lost = await atCode();
    lost.plan(DELETE, noAnswer);
    await lost.flow.press();

    const parts = [...screens, lost].flatMap((phone) => partsOf(phone.flow.view()));
    const rows = yourDataRows().flatMap((row) => [row.label, row.hint]);
    expect(parts.length).toBeGreaterThan(20);
    expect(rows).toHaveLength(4);
    for (const part of [...parts, ...rows]) {
      expect(
        patterns.some((pattern) => pattern.test(part.trim())),
        part,
      ).toBe(true);
      expect(part).not.toMatch(TRADE);
    }
  });
});
