// Spec: agent-os/specs/2026-12-20-2001-login-security-edits (B278): change password, username
// and email from Me > Login & security, on the B37 routes. Screens don't load in node, so their
// logic lives in plain .ts forms tested here (change-password-form.ts, change-username-form.ts,
// change-email-form.ts, email-change-draft.ts); route files and screens are checked on disk.
import {
  type ApiClient,
  type ApiResult,
  type AuthClient,
  type AuthSession,
  createSessionStore,
  type MyLogin,
  type RouteContract,
} from "@jovi/shared";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRoutes, leave, open, start } from "../../../test/screen.fake";
import AccountRoute from "../../app/login-security";
import { createChangeEmailForm, createEmailChangeCodeForm } from "./change-email-form";
import { createChangePasswordForm } from "./change-password-form";
import { createChangeUsernameForm } from "./change-username-form";
import { clearDraftOnSignOut, createEmailChangeDraft } from "./email-change-draft";
import { loginSecurityView, myLoginQuery, openLoginRow } from "./login-security";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-secure-store", async () =>
  (await import("../../../test/screen.fake")).expoSecureStore(),
);
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("expo-file-system", async () =>
  (await import("../../../test/screen.fake")).expoFileSystem(),
);
vi.mock("expo-sharing", async () => (await import("../../../test/screen.fake")).expoSharing());
vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../brand", () => ({ AppLogo: "AppLogo", Mascot: "Mascot" }));

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { recursive: true }): string[];
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const appDir = new URL("../../app/", import.meta.url);
const meDir = new URL("./", import.meta.url);
const routeFile = (path: string) => fs.existsSync(new URL(path, appDir));

const USER = "u-dani";
const DANI: MyLogin = { email: "dani@example.com", username: "dani.levi" };
const CURRENT = " old-van-keys-42 ";
const NEW_PASSWORD = "red-truck-locks-77";
const CODE = "482917";
const NEW_EMAIL = "dani.new@example.com";
const T0 = new Date("2026-12-20T15:00:00Z");
const NOT_LOCKED = /lock/i;

type Answer = ApiResult<unknown>;
type Call = { id: string; input: { body?: Record<string, unknown> } & Record<string, unknown> };
const fail = (status: number | undefined, code: string) =>
  ({ ok: false, ...(status ? { status } : {}), error: { code, message: "m" } }) as Answer;
const ok = (value: unknown) => ({ ok: true, value }) as Answer;
const codeSent = (resendAfterSeconds = 45) => ok({ resendAfterSeconds, expiresInSeconds: 600 });

/** A fake API: answers in turn (the last one repeats), every call kept. */
function fakeApi(...answers: Answer[]) {
  const calls: Call[] = [];
  const api = {
    call: (async (route: RouteContract, input: Call["input"]) => {
      calls.push({ id: route.id, input });
      return answers[Math.min(calls.length - 1, answers.length - 1)];
    }) as ApiClient["call"],
  };
  return { api, calls };
}

/** An API whose answer waits until the test lets it go. */
function hangingApi() {
  const calls: unknown[] = [];
  let answer: (value: Answer) => void = () => undefined;
  const api = {
    call: ((_route: RouteContract, input: unknown) => {
      calls.push(input);
      return new Promise<Answer>((resolve) => {
        answer = resolve;
      });
    }) as ApiClient["call"],
  };
  return { api, calls, answer: (value: Answer) => answer(value) };
}

/** A clock the test moves. */
function fakeClock(start = T0) {
  let at = start;
  return {
    now: () => at,
    move(seconds: number) {
      at = new Date(at.getTime() + seconds * 1000);
    },
  };
}

/** Auth signed in as Dani; the test can sign someone else in. */
function signedInAuth() {
  let session: AuthSession | null = { accessToken: "access", userId: USER };
  let tell: (next: AuthSession | null) => void = () => undefined;
  const auth: AuthClient = {
    sendCode: async () => ({ ok: false, error: "send_failed" }) as never,
    verifyCode: async () => ({ ok: false, error: "verify_failed" }) as never,
    getSession: async () => session,
    onSessionChange: (listener) => {
      tell = listener;
      return () => undefined;
    },
    signOut: async () => {
      session = null;
      tell(null);
    },
  };
  return { auth, signIn: (userId: string) => tell({ accessToken: "other", userId }) };
}

/** The sign out steps as auth/sign-out.ts runs them: every step after the sign out. */
function signOutSteps(store: { signOut(): Promise<void> }) {
  const steps = new Set<() => Promise<void>>();
  return {
    onSignOut(step: () => Promise<void>) {
      steps.add(step);
      return () => {
        steps.delete(step);
      };
    },
    async signOut() {
      await store.signOut();
      await Promise.all([...steps].map((step) => step()));
    },
  };
}

type FieldView = {
  key: string;
  label: string;
  value: string;
  marked: boolean;
  error: string | null;
  hint?: string | null;
};
const fieldOf = (view: { fields: FieldView[] }, key: string) => {
  const found = view.fields.find((f) => f.key === key);
  if (!found) throw new Error(`no field ${key}`);
  return found;
};

function passwordForm(answers: Answer[] = [ok(undefined)], api = fakeApi(...answers)) {
  const onDone = vi.fn();
  const form = createChangePasswordForm({ api: api.api, onDone });
  return { form, onDone, calls: api.calls };
}

function usernameForm(answers: Answer[] = [ok(DANI)], current: string | null = "dani.levi") {
  const { api, calls } = fakeApi(...answers);
  const queryClient = new QueryClient();
  const onDone = vi.fn();
  const form = createChangeUsernameForm({
    api,
    queryClient,
    userId: USER,
    username: current,
    onDone,
  });
  return { form, onDone, calls, queryClient, api };
}

function emailForm(
  answers: Answer[] = [codeSent()],
  draft = createEmailChangeDraft(),
  clock = fakeClock(),
) {
  const { api, calls } = fakeApi(...answers);
  const onSent = vi.fn();
  const form = createChangeEmailForm({ api, draft, onSent, now: clock.now });
  return { form, onSent, calls, draft, clock, api };
}

/** Change email sent (202), then the code step over the same draft and clock. */
async function codeStep(
  answers: Answer[] = [ok({ ...DANI, email: NEW_EMAIL })],
  resendAfterSeconds = 45,
) {
  const email = emailForm([codeSent(resendAfterSeconds)]);
  email.form.change("email", ` ${NEW_EMAIL} `);
  email.form.change("password", CURRENT);
  await email.form.submit();
  const { api, calls } = fakeApi(...answers);
  const queryClient = new QueryClient();
  const onDone = vi.fn();
  const onRestart = vi.fn();
  const form = createEmailChangeCodeForm({
    api,
    draft: email.draft,
    queryClient,
    userId: USER,
    onDone,
    onRestart,
    now: email.clock.now,
  });
  return { form, onDone, onRestart, calls, queryClient, email, clock: email.clock, api };
}

async function typePasswords(form: ReturnType<typeof createChangePasswordForm>) {
  form.change("current", CURRENT);
  form.change("new", NEW_PASSWORD);
  await form.submit();
}

async function typeUsername(
  form: ReturnType<typeof createChangeUsernameForm>,
  name = " Dani.Fixes ",
) {
  form.change("username", name);
  form.change("password", CURRENT);
  await form.submit();
}

async function typeEmail(form: ReturnType<typeof createChangeEmailForm>) {
  form.change("email", ` ${NEW_EMAIL} `);
  form.change("password", CURRENT);
  await form.submit();
}

/** Login & security as the query holds it after a save. */
function shownLogin(queryClient: QueryClient) {
  const data = queryClient.getQueryData<MyLogin>(myLoginQuery(fakeApi().api, USER).queryKey);
  const view = loginSecurityView({ isPending: false, data, errorCode: null });
  if (view.state !== "ready") throw new Error(`expected ready, got ${view.state}`);
  return view;
}

function loginRows() {
  const view = loginSecurityView({ isPending: false, data: DANI, errorCode: null });
  if (view.state !== "ready") throw new Error(`expected ready, got ${view.state}`);
  return view.rows;
}
const loginRow = (key: "username" | "email" | "password") => loginRows().find((r) => r.key === key);

afterEach(async () => {
  if (vi.isFakeTimers()) await leave();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Login & security rows (B278)", () => {
  it("Given Login & security, when it shows, then the Password, Username and Email rows each show a chevron and are buttons with an a11y label", async () => {
    await start(T0.toISOString());
    fakeRoutes({ getMyLogin: () => ok(DANI) });

    const page = await open(AccountRoute);

    // A ListRow with an `onPress` is a button with a chevron, read aloud as its title and value.
    for (const { label, value } of loginRows()) {
      expect(page.row(label)).toMatchObject({
        title: label,
        value,
        onPress: expect.any(Function),
      });
    }
  });

  it("Given Login & security, when the Password row is tapped, then Change password opens", () => {
    const row = loginRow("password");

    expect(row?.href).toBe("/change-password");
    expect(routeFile("change-password.tsx")).toBe(true);
  });

  it('Given Login & security, when the Username row is tapped, then Change username opens with the current username filled, or empty when "Not set"', () => {
    const named = usernameForm([ok(DANI)], "dani.levi");
    const notSet = usernameForm([ok(DANI)], null);

    const row = loginRow("username");

    expect(row?.href).toBe("/change-username");
    expect(routeFile("change-username.tsx")).toBe(true);
    expect(fieldOf(named.form.view(), "username").value).toBe("dani.levi");
    expect(fieldOf(notSet.form.view(), "username").value).toBe("");
  });

  it('Given Login & security, when the Email row is tapped, then Change email opens with an empty "New email"', () => {
    const screen = fs.readFileSync(new URL("screens/LoginSecurityScreen.tsx", meDir), "utf8");
    // A change left from before (never confirmed) sits in the one draft the screens share.
    const draft = createEmailChangeDraft();
    draft.set({
      email: "old.try@example.com",
      password: CURRENT,
      sentAt: T0,
      resendAfterSeconds: 45,
    });
    const row = loginRow("email");
    const push = vi.fn();

    if (row) openLoginRow(row, { push, draft });
    const { form } = emailForm(undefined, draft);

    expect(push).toHaveBeenCalledWith("/change-email");
    expect(routeFile("change-email.tsx")).toBe(true);
    expect(draft.read()).toBeNull();
    expect(fieldOf(form.view(), "email")).toMatchObject({ label: "New email", value: "" });
    expect(screen).toMatch(/openLoginRow\(row, \{[^}]*draft: emailChangeDraft/);
  });
});

describe("Change password (B278)", () => {
  it('Given Change password, when it shows, then it has "Change password", "Type your current password, then a new one.", "Current password", "New password", the leaked-password hint, the "logs you out on your other devices" notice and "Save password"', () => {
    const { form } = passwordForm();

    const view = form.view();

    expect(view.title).toBe("Change password");
    expect(view.body).toBe("Type your current password, then a new one.");
    expect(view.fields.map((f) => [f.key, f.label])).toEqual([
      ["current", "Current password"],
      ["new", "New password"],
    ]);
    expect(fieldOf(view, "new").hint).toBe(
      "At least 10 characters. We check it against known leaked passwords.",
    );
    expect(view.notice).toBe("Saving logs you out on your other devices, for safety.");
    expect(view.button).toEqual({ label: "Save password", sending: false });
    expect(view.message).toBeNull();
  });

  it('Given an empty current or new password, when "Save password" is tapped, then no call is made and the empty field is marked', async () => {
    const noCurrent = passwordForm();
    const noNew = passwordForm();
    noCurrent.form.change("new", NEW_PASSWORD);
    noNew.form.change("current", CURRENT);

    await noCurrent.form.submit();
    await noNew.form.submit();

    expect(noCurrent.calls).toEqual([]);
    expect(noNew.calls).toEqual([]);
    expect(fieldOf(noCurrent.form.view(), "current").marked).toBe(true);
    expect(fieldOf(noCurrent.form.view(), "new").marked).toBe(false);
    expect(fieldOf(noNew.form.view(), "current").marked).toBe(false);
    expect(fieldOf(noNew.form.view(), "new").marked).toBe(true);
  });

  it('Given both passwords, when "Save password" is tapped, then `POST /v1/me/password` gets them as typed, and on 204 Login & security shows again and the person stays signed in', async () => {
    const { form, calls, onDone } = passwordForm([ok(undefined)]);
    // The form and its hook get only the API and a way back: no sign out or session to end.
    const code = ["change-password-form.ts", "hooks/use-change-password.ts"]
      .map((file) => fs.readFileSync(new URL(file, meDir), "utf8"))
      .join("\n");

    await typePasswords(form);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.id).toBe("changePassword");
    expect(calls[0]?.input.body).toEqual({ currentPassword: CURRENT, newPassword: NEW_PASSWORD });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith();
    expect(code).not.toMatch(/signOut|sessionStore|onSignOut/);
  });

  it('Given a `login_failed` answer, when it shows, then the current password field shows "That password doesn\'t match." and never says "locked" (D5)', async () => {
    const { form, onDone } = passwordForm([fail(422, "login_failed")]);

    await typePasswords(form);

    expect(fieldOf(form.view(), "current")).toMatchObject({
      marked: true,
      error: "That password doesn't match.",
    });
    expect(fieldOf(form.view(), "new").error).toBeNull();
    expect(JSON.stringify(form.view())).not.toMatch(NOT_LOCKED);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("Given a `password_rejected` answer, when it shows, then the new password field shows the too-short-or-leaked message and both fields keep what was typed", async () => {
    const { form } = passwordForm([fail(422, "password_rejected")]);

    await typePasswords(form);

    const error = fieldOf(form.view(), "new").error ?? "";
    expect(error).toMatch(/10 characters/);
    expect(error).toMatch(/leak/i);
    expect(fieldOf(form.view(), "new").marked).toBe(true);
    expect(form.view().fields.map((f) => f.value)).toEqual([CURRENT, NEW_PASSWORD]);
  });
});

describe("Change username (B278)", () => {
  it('Given Change username, when it shows, then it has "Change username", "You can log in with your username or your email.", "Username" with the "3–30 letters, digits, . or _" hint, "Password" with "To make sure it\'s you." and "Save username" (D3)', () => {
    const { form } = usernameForm();

    const view = form.view();

    expect(view.title).toBe("Change username");
    expect(view.body).toBe("You can log in with your username or your email.");
    expect(view.fields.map((f) => [f.key, f.label, f.hint])).toEqual([
      ["username", "Username", "3–30 letters, digits, . or _"],
      ["password", "Password", "To make sure it's you."],
    ]);
    expect(view.button).toEqual({ label: "Save username", sending: false });
    expect(view.message).toBeNull();
  });

  it('Given a username that breaks the username rule or an empty password, when "Save username" is tapped, then no call is made and the field is marked (D7)', async () => {
    const badNames = ["ab", "dani levi", "1234567", "x".repeat(31), "dani!"];
    const runs = badNames.map(() => usernameForm());
    const noPassword = usernameForm();

    for (const [i, run] of runs.entries()) await typeUsername(run.form, badNames[i]);
    noPassword.form.change("username", "dani.fixes");
    await noPassword.form.submit();

    for (const run of runs) {
      expect(run.calls).toEqual([]);
      expect(fieldOf(run.form.view(), "username").marked).toBe(true);
      expect(fieldOf(run.form.view(), "password").marked).toBe(false);
    }
    expect(noPassword.calls).toEqual([]);
    expect(fieldOf(noPassword.form.view(), "username").marked).toBe(false);
    expect(fieldOf(noPassword.form.view(), "password").marked).toBe(true);
  });

  it('Given a username that breaks the username rule and an empty password, when "Save username" is tapped, then no call is made and both fields are marked (D7)', async () => {
    const { form, calls } = usernameForm();
    form.change("username", "ab");

    await form.submit();

    expect(calls).toEqual([]);
    expect(fieldOf(form.view(), "username").marked).toBe(true);
    expect(fieldOf(form.view(), "password").marked).toBe(true);
  });

  it('Given a valid username and the password, when "Save username" is tapped, then `PUT /v1/me/username` gets the trimmed username and the password, and Login & security shows the username from the answer', async () => {
    const { form, calls, onDone, queryClient } = usernameForm([
      ok({ ...DANI, username: "dani.fixes" }),
    ]);

    await typeUsername(form, "  Dani.Fixes ");

    expect(calls).toHaveLength(1);
    expect(calls[0]?.id).toBe("setUsername");
    expect(calls[0]?.input.body).toEqual({ username: "Dani.Fixes", currentPassword: CURRENT });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(shownLogin(queryClient).rows.find((r) => r.key === "username")?.value).toBe(
      "dani.fixes",
    );
  });

  it('Given a `username_taken` answer, when it shows, then the username field shows "This username is taken" and the fields keep what was typed', async () => {
    const { form, onDone } = usernameForm([fail(409, "username_taken")]);

    await typeUsername(form, "dani.fixes");

    expect(fieldOf(form.view(), "username")).toMatchObject({
      marked: true,
      error: "This username is taken",
    });
    expect(form.view().fields.map((f) => f.value)).toEqual(["dani.fixes", CURRENT]);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('Given a `login_failed` answer, when it shows, then the password field shows "That password doesn\'t match." and never says "locked" (D5)', async () => {
    const { form } = usernameForm([fail(422, "login_failed")]);

    await typeUsername(form, "dani.fixes");

    expect(fieldOf(form.view(), "password")).toMatchObject({
      marked: true,
      error: "That password doesn't match.",
    });
    expect(fieldOf(form.view(), "username").error).toBeNull();
    expect(JSON.stringify(form.view())).not.toMatch(NOT_LOCKED);
  });
});

describe("Change email (B278)", () => {
  it('Given Change email, when it shows, then it has "Change email", "We send a code to the new email. Your old email works until you type the code.", "New email", "Password" with "To make sure it\'s you." and "Send code"', () => {
    const { form } = emailForm();

    const view = form.view();

    expect(view.title).toBe("Change email");
    expect(view.body).toBe(
      "We send a code to the new email. Your old email works until you type the code.",
    );
    expect(view.fields.map((f) => [f.key, f.label])).toEqual([
      ["email", "New email"],
      ["password", "Password"],
    ]);
    expect(fieldOf(view, "password").hint).toBe("To make sure it's you.");
    expect(view.button).toEqual({ label: "Send code", sending: false });
    expect(view.message).toBeNull();
  });

  it('Given an empty new email or password, when "Send code" is tapped, then no call is made and the empty field is marked', async () => {
    const noEmail = emailForm();
    const noPassword = emailForm();
    noEmail.form.change("email", "   ");
    noEmail.form.change("password", CURRENT);
    noPassword.form.change("email", NEW_EMAIL);

    await noEmail.form.submit();
    await noPassword.form.submit();

    expect(noEmail.calls).toEqual([]);
    expect(noPassword.calls).toEqual([]);
    expect(fieldOf(noEmail.form.view(), "email").marked).toBe(true);
    expect(fieldOf(noEmail.form.view(), "password").marked).toBe(false);
    expect(fieldOf(noPassword.form.view(), "email").marked).toBe(false);
    expect(fieldOf(noPassword.form.view(), "password").marked).toBe(true);
  });

  it('Given a new email and the password, when "Send code" is tapped, then `POST /v1/me/email` gets the trimmed email and the password, and on 202 the code step opens naming the new email', async () => {
    const { form, calls, onSent, draft, clock } = emailForm([codeSent()]);

    await typeEmail(form);
    const code = createEmailChangeCodeForm({
      api: fakeApi().api,
      draft,
      queryClient: new QueryClient(),
      userId: USER,
      onDone: vi.fn(),
      onRestart: vi.fn(),
      now: clock.now,
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.id).toBe("requestEmailChange");
    expect(calls[0]?.input.body).toEqual({ newEmail: NEW_EMAIL, currentPassword: CURRENT });
    expect(onSent).toHaveBeenCalledTimes(1);
    expect(routeFile("change-email-code.tsx")).toBe(true);
    expect(code.view().body).toContain(NEW_EMAIL);
  });

  it('Given a `login_failed` answer to "Send code", when it shows, then the password field shows "That password doesn\'t match." and never says "locked" (D5)', async () => {
    const { form, onSent } = emailForm([fail(422, "login_failed")]);

    await typeEmail(form);

    expect(fieldOf(form.view(), "password")).toMatchObject({
      marked: true,
      error: "That password doesn't match.",
    });
    expect(fieldOf(form.view(), "email").error).toBeNull();
    expect(JSON.stringify(form.view())).not.toMatch(NOT_LOCKED);
    expect(onSent).not.toHaveBeenCalled();
  });

  it('Given an email another person uses, when "Send code" gets the same 202, then the code step opens the same way (choice 3)', async () => {
    const free = emailForm([codeSent()]);
    const used = emailForm([codeSent()]);
    free.form.change("email", NEW_EMAIL);
    free.form.change("password", CURRENT);
    used.form.change("email", "avi@example.com");
    used.form.change("password", CURRENT);

    await free.form.submit();
    await used.form.submit();
    const codeView = (run: typeof free) =>
      createEmailChangeCodeForm({
        api: fakeApi().api,
        draft: run.draft,
        queryClient: new QueryClient(),
        userId: USER,
        onDone: vi.fn(),
        onRestart: vi.fn(),
        now: run.clock.now,
      }).view();

    expect(used.onSent).toHaveBeenCalledTimes(1);
    expect(used.form.view().message).toBeNull();
    expect(codeView(used).body).toContain("avi@example.com");
    expect(codeView(used).title).toBe(codeView(free).title);
    expect(codeView(used).body.replace("avi@example.com", "X")).toBe(
      codeView(free).body.replace(NEW_EMAIL, "X"),
    );
  });

  it("Given the code step, when 6 digits are typed and confirmed, then `POST /v1/me/email/confirm` gets the new email and the code, and Login & security shows the new email from the answer", async () => {
    const { form, calls, onDone, queryClient } = await codeStep([
      ok({ ...DANI, email: NEW_EMAIL }),
    ]);

    form.change(CODE);
    await form.confirm();

    expect(calls).toHaveLength(1);
    expect(calls[0]?.id).toBe("confirmEmailChange");
    expect(calls[0]?.input.body).toEqual({ newEmail: NEW_EMAIL, code: CODE });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(shownLogin(queryClient).rows.find((r) => r.key === "email")?.value).toBe(NEW_EMAIL);
  });

  it('Given a `code_invalid` answer, when it shows, then a "That code didn\'t work. Ask for a new one." message shows and the boxes are cleared', async () => {
    const { form, onDone } = await codeStep([fail(422, "code_invalid")]);

    form.change(CODE);
    await form.confirm();

    expect(form.view().message).toBe("That code didn't work. Ask for a new one.");
    expect(form.view().digits).toBe("");
    expect(onDone).not.toHaveBeenCalled();
  });

  it('Given the code step, when the resend wait from the 202 has passed and "Send a new code" is tapped, then the code is asked for again with the same email and the wait starts again', async () => {
    const { form, clock, calls } = await codeStep([codeSent(45)], 45);
    const waitAtStart = form.view().resend.wait;
    clock.move(31);
    const waitAfter31 = form.view().resend.wait;
    clock.move(15);
    const waitAfter46 = form.view().resend.wait;

    await form.resend();

    expect(waitAtStart).not.toBeNull();
    expect(waitAfter31).not.toBeNull();
    expect(waitAfter46).toBeNull();
    expect(form.view().resend.label).toBe("Send a new code");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.id).toBe("requestEmailChange");
    expect(calls[0]?.input.body).toEqual({ newEmail: NEW_EMAIL, currentPassword: CURRENT });
    expect(form.view().resend.wait).not.toBeNull();
  });

  it("Given the code step, when the person goes back, then Change email shows with the new email kept and the password field empty", async () => {
    const { email, form } = await codeStep();

    form.close();
    const again = createChangeEmailForm({
      api: fakeApi().api,
      draft: email.draft,
      onSent: vi.fn(),
      now: email.clock.now,
    });

    expect(fieldOf(again.view(), "email").value).toBe(NEW_EMAIL);
    expect(fieldOf(again.view(), "password").value).toBe("");
    expect(email.draft.read()?.password).toBeNull();
  });

  it('Given the code step, when it closes, then the password is dropped from memory and "Send a new code" sends nothing', async () => {
    const { form, clock, calls, email } = await codeStep([codeSent(45)], 45);
    clock.move(46);

    form.close();
    await form.resend();

    expect(email.draft.read()).toMatchObject({ email: NEW_EMAIL, password: null });
    expect(JSON.stringify(email.draft.read())).not.toContain(CURRENT.trim());
    expect(calls).toEqual([]);
  });

  it('Given a `login_failed` answer to "Send a new code", when it shows, then the change is dropped and Change email opens again', async () => {
    const { form, clock, onRestart, onDone, email } = await codeStep([fail(422, "login_failed")]);
    clock.move(46);

    await form.resend();

    expect(email.draft.read()).toBeNull();
    expect(onRestart).toHaveBeenCalledTimes(1);
    expect(onRestart).toHaveBeenCalledWith();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("Given an email change waiting for its code, when the person signs out, someone else signs in or a 401 ends the session, then the new email and the password are dropped", async () => {
    const runs = await Promise.all([codeStep(), codeStep(), codeStep()]);
    const [signedOut, switched, ended] = await Promise.all(
      runs.map(async (run) => {
        const { auth, signIn } = signedInAuth();
        const store = createSessionStore(auth);
        await store.start();
        const steps = signOutSteps(store);
        clearDraftOnSignOut(run.email.draft, { onSignOut: steps.onSignOut, session: store });
        return { run, store, steps, signIn };
      }),
    );
    const wiring = fs.readFileSync(new URL("hooks/app-email-change-draft.ts", meDir), "utf8");

    await signedOut?.steps.signOut();
    switched?.signIn("u-avi");
    await ended?.store.signOutIfToken("access");
    const next = emailForm(undefined, signedOut?.run.email.draft);

    for (const run of [signedOut, switched, ended]) expect(run?.run.email.draft.read()).toBeNull();
    expect(fieldOf(next.form.view(), "email").value).toBe("");
    expect(wiring).toMatch(
      /clearDraftOnSignOut\(emailChangeDraft, \{ onSignOut, session: sessionStore \}\)/,
    );
  });
});

/** Every edit screen's main step, run with one answer; what it kept is read back. */
const editScreens = {
  password: async (answer: Answer) => {
    const { form, calls } = passwordForm([answer]);
    await typePasswords(form);
    return { view: form.view(), calls, typed: [CURRENT, NEW_PASSWORD] };
  },
  username: async (answer: Answer) => {
    const { form, calls } = usernameForm([answer]);
    await typeUsername(form, "dani.fixes");
    return { view: form.view(), calls, typed: ["dani.fixes", CURRENT] };
  },
  email: async (answer: Answer) => {
    const { form, calls } = emailForm([answer]);
    form.change("email", NEW_EMAIL);
    form.change("password", CURRENT);
    await form.submit();
    return { view: form.view(), calls, typed: [NEW_EMAIL, CURRENT] };
  },
  emailCode: async (answer: Answer) => {
    const { form, calls } = await codeStep([answer]);
    form.change(CODE);
    await form.confirm();
    return {
      view: { ...form.view(), fields: [] as FieldView[] },
      calls,
      typed: [] as string[],
      digits: form.view().digits,
    };
  },
};
const kept = (run: { view: { fields: FieldView[] }; typed: string[] }) =>
  expect(run.view.fields.map((f) => f.value)).toEqual(run.typed);

// Spec: agent-os/specs/2026-12-25-1947-help-and-email-limit
describe("Email changes on the phone (B647)", () => {
  const { env } = (
    globalThis as unknown as { process: { env: Record<string, string | undefined> } }
  ).process;
  const zoneBefore = env.TZ;
  /** Dec 25, 3:19:30 PM in New York, the phone's own zone here. */
  const AT = new Date("2026-12-25T20:19:30Z");
  const DAY_SECONDS = 24 * 60 * 60;
  const FEW_MINUTES = "Too many tries. Wait a few minutes, then try again.";
  const limited = (seconds: number, code = "rate_limited"): Answer => {
    const wait = { retryAfterSeconds: seconds };
    return { ...fail(429, code), ...wait };
  };
  const ask = async (answer: Answer) => {
    const { form, onSent } = emailForm([answer], createEmailChangeDraft(), fakeClock(AT));
    await typeEmail(form);
    return { view: form.view(), onSent };
  };
  /** "Send a new code" pressed at `AT`, with the digits typed. */
  const askAgain = async (answer: Answer) => {
    const { form, clock, calls } = await codeStep([answer]);
    clock.move((AT.getTime() - clock.now().getTime()) / 1000);
    form.change(CODE);
    await form.resend();
    expect(calls.map((one) => one.id)).toEqual(["requestEmailChange"]);
    return form.view();
  };

  beforeEach(() => {
    env.TZ = "America/New_York";
  });
  afterEach(() => {
    if (zoneBefore === undefined) delete env.TZ;
    else env.TZ = zoneBefore;
  });

  it('Given it is Dec 25, 3:19:30 PM on the phone and the API answers 429 with a wait of 24 hours, when an email change is asked for, then "Too many tries. Try again on Dec 26 at 3:20 PM." shows and the new email is kept', async () => {
    const { view, onSent } = await ask(limited(DAY_SECONDS));

    expect(view.message).toBe("Too many tries. Try again on Dec 26 at 3:20 PM.");
    expect(fieldOf(view, "email").value.trim()).toBe(NEW_EMAIL);
    expect(onSent).not.toHaveBeenCalled();
  });

  it('Given the same answer to "Send a new code", then the same line shows on the code page and the typed digits stay', async () => {
    const view = await askAgain(limited(DAY_SECONDS));

    expect(view.message).toBe("Too many tries. Try again on Dec 26 at 3:20 PM.");
    expect(view.digits).toBe(CODE);
  });

  it("Given a wait that ends on a whole minute, then that minute shows, not the next one", async () => {
    const { view } = await ask(limited(30));

    expect(view.message).toBe("Too many tries. Try again on Dec 25 at 3:20 PM.");
  });

  // A guard: it holds today.
  it('Given a 429 `rate_limited` with no wait, then "Too many tries. Wait a few minutes, then try again." shows as before', async () => {
    const first = await ask(fail(429, "rate_limited"));
    const again = await askAgain(fail(429, "rate_limited"));

    expect([first.view.message, again.message]).toEqual([FEW_MINUTES, FEW_MINUTES]);
  });

  // A guard: it holds today. The answer has a wait too, so the code picks the words, not the number.
  it("Given a `resend_too_soon` answer, then its own words show as before", async () => {
    const first = await ask(limited(20, "resend_too_soon"));
    const again = await askAgain(limited(20, "resend_too_soon"));

    const words = "Wait a few seconds, then try again.";
    expect([first.view.message, again.message]).toEqual([words, words]);
  });
});

describe("Every edit screen (B278)", () => {
  it("Given a `login_failed` answer, when it shows, then every password field is emptied to be typed again, and the username or new email is kept (D5)", async () => {
    const wrong = fail(422, "login_failed");

    const password = await editScreens.password(wrong);
    const username = await editScreens.username(wrong);
    const email = await editScreens.email(wrong);

    expect(password.view.fields.map((f) => f.value)).toEqual(["", ""]);
    expect(username.view.fields.map((f) => f.value)).toEqual(["dani.fixes", ""]);
    expect(email.view.fields.map((f) => f.value)).toEqual([NEW_EMAIL, ""]);
  });

  it("Given a `rate_limited` or `resend_too_soon` answer, when it shows, then a wait-and-try-again message shows and what was typed is kept", async () => {
    const runs = [
      await editScreens.password(fail(429, "rate_limited")),
      await editScreens.username(fail(429, "rate_limited")),
      await editScreens.email(fail(429, "rate_limited")),
      await editScreens.email(fail(429, "resend_too_soon")),
    ];
    const code = await editScreens.emailCode(fail(429, "rate_limited"));

    for (const run of [...runs, code]) {
      expect(run.view.message ?? "").toMatch(/wait/i);
      expect(run.view.message ?? "").toMatch(/try again/i);
    }
    for (const run of runs) kept(run);
    expect(code.digits).toBe(CODE);
  });

  it("Given an `auth_unavailable`, `email_unavailable`, `database_busy` or unknown answer, when it shows, then a try-again message shows and what was typed is kept", async () => {
    const runs = [
      await editScreens.password(fail(503, "auth_unavailable")),
      await editScreens.password(fail(503, "database_busy")),
      await editScreens.username(fail(503, "database_busy")),
      await editScreens.username(fail(500, "something_new")),
      await editScreens.email(fail(503, "email_unavailable")),
      await editScreens.email(fail(503, "database_busy")),
    ];
    const code = await editScreens.emailCode(fail(503, "database_busy"));

    for (const run of [...runs, code]) {
      expect(run.view.message ?? "").toMatch(/try again/i);
      expect(run.view.message ?? "").not.toMatch(/wait|no connection|match/i);
    }
    for (const run of runs) kept(run);
    expect(code.digits).toBe(CODE);
  });

  it("Given no network, when the main button is tapped, then the no-connection message shows and what was typed is kept", async () => {
    const offline = fail(undefined, "service_unavailable");
    const runs = [
      await editScreens.password(offline),
      await editScreens.username(offline),
      await editScreens.email(offline),
    ];
    const code = await editScreens.emailCode(offline);

    for (const run of [...runs, code]) expect(run.view.message ?? "").toMatch(/no connection/i);
    for (const run of runs) kept(run);
    expect(code.digits).toBe(CODE);
  });

  it("Given a save in flight, when the main button is tapped again, then no second call is made", async () => {
    const password = hangingApi();
    const passwordRun = createChangePasswordForm({ api: password.api, onDone: vi.fn() });
    passwordRun.change("current", CURRENT);
    passwordRun.change("new", NEW_PASSWORD);
    const username = hangingApi();
    const usernameRun = createChangeUsernameForm({
      api: username.api,
      queryClient: new QueryClient(),
      userId: USER,
      username: null,
      onDone: vi.fn(),
    });
    usernameRun.change("username", "dani.fixes");
    usernameRun.change("password", CURRENT);
    const email = hangingApi();
    const emailRun = createChangeEmailForm({
      api: email.api,
      draft: createEmailChangeDraft(),
      onSent: vi.fn(),
      now: fakeClock().now,
    });
    emailRun.change("email", NEW_EMAIL);
    emailRun.change("password", CURRENT);

    const first = [passwordRun.submit(), usernameRun.submit(), emailRun.submit()];
    await new Promise((resolve) => setTimeout(resolve, 0));
    const sending = [passwordRun, usernameRun, emailRun].map((f) => f.view().button.sending);
    await Promise.all([passwordRun.submit(), usernameRun.submit(), emailRun.submit()]);
    password.answer(ok(undefined));
    username.answer(ok(DANI));
    email.answer(codeSent());
    await Promise.all(first);

    expect(sending).toEqual([true, true, true]);
    expect(password.calls).toHaveLength(1);
    expect(username.calls).toHaveLength(1);
    expect(email.calls).toHaveLength(1);
  });

  it("Given any edit, when it succeeds or fails, then no password or code is put in route params, device storage or logs", async () => {
    const logs: unknown[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        logs.push(...args);
      });
    }
    const passwordOk = passwordForm([ok(undefined)]);
    const passwordFailed = passwordForm([fail(422, "login_failed")]);
    const usernameOk = usernameForm([ok(DANI)]);
    const usernameFailed = usernameForm([fail(503, "database_busy")]);
    const sent = emailForm([codeSent()]);
    const confirmed = await codeStep([ok({ ...DANI, email: NEW_EMAIL })]);
    const refused = await codeStep([fail(422, "code_invalid")]);

    await typePasswords(passwordOk.form);
    await typePasswords(passwordFailed.form);
    await typeUsername(usernameOk.form, "dani.fixes");
    await typeUsername(usernameFailed.form, "dani.fixes");
    await typeEmail(sent.form);
    for (const run of [confirmed, refused]) {
      run.form.change(CODE);
      await run.form.confirm();
    }

    // Every way out of an edit screen is a bare callback: nothing typed rides along as a param.
    for (const done of [passwordOk.onDone, usernameOk.onDone, sent.onSent, confirmed.onDone]) {
      expect(done).toHaveBeenCalledWith();
    }
    const sources = fs
      .readdirSync(meDir, { recursive: true })
      .filter((file) => /\.tsx?$/.test(file) && !file.endsWith(".test.ts"))
      .map((file) => fs.readFileSync(new URL(file, meDir), "utf8"))
      .join("\n");
    expect(sources).not.toMatch(/deviceStorage|AsyncStorage|SecureStore/);
    expect(sources).not.toMatch(/useLocalSearchParams|params:\s*\{[^}]*(password|code)/i);
    const logged = JSON.stringify(logs);
    for (const secret of [CURRENT.trim(), NEW_PASSWORD, CODE]) expect(logged).not.toContain(secret);
  });
});

describe("Login & security edit permissions (B278)", () => {
  it("Given no one is signed in, when an edit screen is asked for, then it cannot be opened (only the log in screens exist)", () => {
    const layout = fs.readFileSync(new URL("_layout.tsx", appDir), "utf8");
    const signedIn = layout.slice(layout.indexOf('guard={screen === "tabs"}'));
    const signedInBlock = signedIn.slice(0, signedIn.indexOf("</Stack.Protected>"));

    for (const name of [
      "change-password",
      "change-username",
      "change-email",
      "change-email-code",
    ]) {
      expect(signedInBlock).toContain(`name="${name}"`);
      expect(layout.indexOf(`name="${name}"`)).toBe(layout.lastIndexOf(`name="${name}"`));
      expect(routeFile(`${name}.tsx`)).toBe(true);
      expect(routeFile(`(auth)/${name}.tsx`)).toBe(false);
    }
  });

  it("Given a signed-in owner or tech, when they save an edit, then the app sends no user id, so it only ever changes the caller's own login", async () => {
    const password = passwordForm([ok(undefined)]);
    const username = usernameForm([ok(DANI)]);
    const email = emailForm([codeSent()]);
    const code = await codeStep([ok({ ...DANI, email: NEW_EMAIL })]);

    await typePasswords(password.form);
    await typeUsername(username.form, "dani.fixes");
    await typeEmail(email.form);
    code.form.change(CODE);
    await code.form.confirm();

    const calls = [...password.calls, ...username.calls, ...email.calls, ...code.calls];
    expect(calls.map((c) => c.id)).toEqual([
      "changePassword",
      "setUsername",
      "requestEmailChange",
      "confirmEmailChange",
    ]);
    for (const call of calls) {
      expect(JSON.stringify(call.input)).not.toMatch(/user_?id|u-dani/i);
      expect(call.input.params ?? {}).toEqual({});
    }
  });
});
