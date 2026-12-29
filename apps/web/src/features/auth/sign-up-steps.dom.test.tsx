// B275 acceptance: create account by email, the emailed code, and the links to and from log in,
// in a real DOM with the real Supabase adapter on a stubbed fetch (no network).
// Spec: agent-os/specs/2026-12-19-0905-web-create-account
// Design: design/web/new-team-actions-job-money-insights-and-log-in-web/auth-create-account-default.png
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  type AuthAnswers,
  CODE,
  CONFIGURED,
  loadPage,
  STAY_LOGGED_IN,
  sessionTokenWith,
  stubBrowser,
} from "../../../test/auth.fake";
import { en } from "../../i18n/en";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NAME = "Maria Lopez";
const EMAIL = "owner@example.com";
const PASSWORD = "a-good-password-1";
const CODES = "/auth/sign-up/codes";
const SIGN_UP = "/auth/sign-up";
const CREATE_ACCOUNT = "/create-account";
const LOG_IN = "/log-in";
/** A new owner holds no business yet. */
const NO_BUSINESS = {};
const LEAKED_ANSWER = {
  status: 422,
  code: "password_rejected",
  details: [{ path: "password", message: "leaked" }],
};
const RETRY = /try again/i;
/** B732: it may have worked, so it never says "try again". */
const LOST_LINE =
  "We can't tell if your password was saved. Go back and log in with it. If that doesn't work, ask for a new code.";
const FEW_MINUTES = /few minutes/i;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Types into a React-controlled input the way the browser does. */
function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/** The input a visible label names (by `htmlFor`, or the input inside the label). */
function field(labelText: string): HTMLInputElement | null {
  const label = [...host.querySelectorAll("label")].find(
    (each) => each.textContent?.trim() === labelText,
  );
  if (!label) return null;
  const id = label.getAttribute("for");
  return id
    ? host.querySelector<HTMLInputElement>(`#${CSS.escape(id)}`)
    : label.querySelector("input");
}

const button = (text: string) =>
  [...host.querySelectorAll<HTMLButtonElement>("button, a")].find(
    (each) => each.textContent?.trim() === text,
  ) as HTMLButtonElement | undefined;

const link = (text: string) =>
  [...host.querySelectorAll<HTMLAnchorElement>("a")].find(
    (each) => each.textContent?.trim() === text,
  );

const alerts = () =>
  [...host.querySelectorAll('[role="alert"]')].map((each) => each.textContent?.trim() ?? "");
const alertText = () => alerts().join(" ");

const codeInput = () => host.querySelector<HTMLInputElement>('input[inputmode="numeric"]');
const text = () => host.textContent ?? "";

/** Presses a button the way a person does: a submit button sends its form. */
async function press(label: string) {
  const target = button(label);
  if (!target) throw new Error(`No "${label}" button on the page`);
  await act(async () => {
    if (target instanceof HTMLButtonElement && target.type === "submit" && target.form) {
      target.form.requestSubmit(target);
    } else target.click();
  });
}

async function fill(labelText: string, value: string) {
  const input = field(labelText);
  if (!input) throw new Error(`No "${labelText}" field on the page`);
  await act(async () => type(input, value));
}

interface OpenOptions {
  config?: Record<string, string>;
  auth?: AuthAnswers;
  duringApiCall?: () => Promise<void>;
}

async function openCreateAccount(options: OpenOptions = {}) {
  const browser = stubBrowser({
    businesses: NO_BUSINESS,
    auth: options.auth,
    duringApiCall: options.duringApiCall,
  });
  const { auth } = await loadPage(options.config ?? CONFIGURED);
  await act(async () => {
    await auth.getWebAuth().sessionStore.start();
  });
  act(() => root.render(<auth.CreateAccountPage />));
  const page = () => auth.pageFor(auth.getWebAuth().sessionStore.state());
  return { ...browser, auth, page };
}

async function fillForm(form: {
  name?: string;
  email?: string;
  phone?: string;
  password?: string;
}) {
  await fill("Your name", form.name ?? NAME);
  await fill("Email", form.email ?? EMAIL);
  await fill("Phone (optional)", form.phone ?? "");
  await fill("Password", form.password ?? PASSWORD);
}

/** A good form sent, then the code step. */
async function toCodeStep(form: Parameters<typeof fillForm>[0] = {}) {
  await fillForm(form);
  await press("Email me a code");
  await vi.waitFor(() => expect(codeInput()).not.toBeNull());
}

async function createAccountWith(code: string) {
  const boxes = codeInput() as HTMLInputElement;
  await act(async () => type(boxes, code));
  await press("Create account");
}

const formValues = () => ({
  name: field("Your name")?.value,
  email: field("Email")?.value,
  phone: field("Phone (optional)")?.value,
  password: field("Password")?.value,
});

describe("links (B275)", () => {
  it('Given no one signed in, when the log in page shows, then it has "New here? Create an account", which opens the create account page', async () => {
    stubBrowser();
    const { auth } = await loadPage(CONFIGURED);
    await act(async () => {
      await auth.getWebAuth().sessionStore.start();
    });

    act(() => root.render(<auth.LogInPage />));

    expect(text()).toContain("New here?");
    expect(link("Create an account")?.getAttribute("href")).toBe(CREATE_ACCOUNT);
    expect(auth.CREATE_ACCOUNT_PATH).toBe(CREATE_ACCOUNT);
  });

  it('Given the create account page, when "Have an account? Log in" is pressed, then the log in page shows', async () => {
    await openCreateAccount();

    const back = link("Log in");

    expect(text()).toContain("Have an account?");
    expect(back?.getAttribute("href")).toBe(LOG_IN);
  });
});

describe("create account form (B275)", () => {
  it('Given no one signed in, when the create account page shows, then it has "Create your account", the subtitle, "Your name", "Email", "Phone (optional)" with its helper, "Password" with "At least 10 characters." and "Email me a code", and no "Stay logged in" box', async () => {
    await openCreateAccount({ config: STAY_LOGGED_IN });

    const fields = {
      name: field("Your name"),
      email: field("Email"),
      phone: field("Phone (optional)"),
      password: field("Password"),
    };

    expect(host.querySelector("h1")?.textContent).toBe("Create your account");
    expect(text()).toContain("Use the email you check most. Codes go there.");
    expect(text()).toContain("For your team to call you. Not used to log in.");
    expect(text()).toContain("At least 10 characters.");
    expect(fields.name?.autocomplete).toBe("name");
    expect(fields.email?.autocomplete).toBe("email");
    expect(fields.phone?.autocomplete).toBe("tel");
    expect(fields.password?.type).toBe("password");
    expect(fields.password?.autocomplete).toBe("new-password");
    expect(button("Email me a code")).toBeDefined();
    expect(host.querySelector('input[type="checkbox"]')).toBeNull();
    expect(text()).not.toContain("Stay logged in");
  });

  it('Given an empty name, an empty or bad email, a bad phone and a 9-character password, when "Email me a code" is pressed, then each field shows its line at once and no API call is made', async () => {
    const { passwordCalls } = await openCreateAccount();
    await fillForm({ name: " ", email: "", phone: "123", password: "short-9ch" });

    await press("Email me a code");
    const emptyEmail = alerts();
    await fill("Email", "not-an-email");
    await press("Email me a code");
    const badEmail = alerts();

    expect(emptyEmail).toHaveLength(4);
    expect(emptyEmail.join(" ")).toMatch(/name/i);
    expect(emptyEmail.join(" ")).toMatch(/email/i);
    expect(emptyEmail.join(" ")).toMatch(/phone/i);
    expect(emptyEmail.join(" ")).toMatch(/at least 10/i);
    expect(badEmail).toHaveLength(4);
    expect(badEmail.join(" ")).toMatch(/email/i);
    expect(passwordCalls(CODES)).toEqual([]);
    expect(codeInput()).toBeNull();
  });

  it('Given a password over 128 characters, when "Email me a code" is pressed, then the password line says so and no API call is made', async () => {
    const { passwordCalls } = await openCreateAccount();
    await fillForm({ password: "x".repeat(129) });

    await press("Email me a code");

    expect(alertText()).toMatch(/at most 128/i);
    expect(passwordCalls(CODES)).toEqual([]);
  });

  it.each([
    ["a new address", EMAIL],
    ["a known address", "known@example.com"],
  ])(
    'Given good fields with the phone left empty (%s), when "Email me a code" is pressed, then `POST /auth/sign-up/codes` gets the email and the code step shows, the same for a new and a known address',
    async (_case, email) => {
      const { passwordCalls } = await openCreateAccount();
      await fillForm({ email, phone: "" });

      await press("Email me a code");

      await vi.waitFor(() => expect(codeInput()).not.toBeNull());
      expect(passwordCalls(CODES)).toEqual([{ email, password: PASSWORD }]);
      expect(button("Create account")).toBeDefined();
    },
  );

  it('Given a leaked password, when "Email me a code" is pressed, then the line shows under the password, no code step opens and every field is kept', async () => {
    await openCreateAccount({ auth: { signUpCode: LEAKED_ANSWER } });
    await fillForm({ phone: "555-214-0198" });

    await press("Email me a code");

    await vi.waitFor(() => expect(alertText()).toMatch(/data leak/i));
    expect(field("Password")?.getAttribute("aria-invalid")).toBe("true");
    expect(codeInput()).toBeNull();
    expect(formValues()).toEqual({
      name: NAME,
      email: EMAIL,
      phone: "555-214-0198",
      password: PASSWORD,
    });
  });

  it.each([
    ["resend_too_soon", { status: 429, code: "resend_too_soon" }, /wait/i],
    ["rate_limited", { status: 429, code: "rate_limited" }, FEW_MINUTES],
    ["503", { status: 503, code: "email_unavailable" }, RETRY],
  ] as const)(
    "Given the API answers %s, when a code is asked, then the matching line shows and the form stays with every field kept",
    async (_case, answer, line) => {
      await openCreateAccount({ auth: { signUpCode: answer } });
      await fillForm({ phone: "555-214-0198" });

      await press("Email me a code");

      await vi.waitFor(() => expect(alertText()).toMatch(line));
      expect(codeInput()).toBeNull();
      expect(formValues()).toEqual({
        name: NAME,
        email: EMAIL,
        phone: "555-214-0198",
        password: PASSWORD,
      });
    },
  );

  it('Given a code is being asked, when "Email me a code" is pressed again, then no second call is made', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { passwordCalls } = await openCreateAccount({ duringApiCall: () => held });
    await fillForm({});

    await press("Email me a code");
    const form = host.querySelector<HTMLFormElement>("form");
    await act(async () => form?.requestSubmit());
    release();

    await vi.waitFor(() => expect(codeInput()).not.toBeNull());
    expect(passwordCalls(CODES)).toHaveLength(1);
  });
});

// B917, spec 2026-12-28-1400-servlex-look (Log in and the first day on the web)
describe("code step in the new look (B917)", () => {
  const NEW_LOOK = { ...CONFIGURED, EXPO_PUBLIC_NEW_LOOK: "on" };
  const typeCode = (digits: string) =>
    act(async () => type(codeInput() as HTMLInputElement, digits));

  it("Given the new look, when the last digit is typed, then the account is made with no press, once", async () => {
    const { passwordCalls, page } = await openCreateAccount({ config: NEW_LOOK });
    await toCodeStep();

    expect(text()).toContain("It goes on by itself after the last digit.");
    await typeCode(CODE.slice(0, 5));
    expect(passwordCalls(SIGN_UP)).toEqual([]);
    await typeCode(CODE);

    await vi.waitFor(() => expect(page()).toBe("set_up"));
    expect(passwordCalls(SIGN_UP)).toHaveLength(1);
  });

  it("Given a try that failed with the code still there, then it is sent again only by the button", async () => {
    const { passwordCalls } = await openCreateAccount({
      config: NEW_LOOK,
      auth: { signUp: { status: 429, code: "rate_limited" } },
    });
    await toCodeStep();
    await typeCode(CODE);
    await vi.waitFor(() => expect(alertText()).toMatch(FEW_MINUTES));
    expect(passwordCalls(SIGN_UP)).toHaveLength(1);

    await press("Create account");

    await vi.waitFor(() => expect(passwordCalls(SIGN_UP)).toHaveLength(2));
  });

  it("Given a wrong code, then the boxes are empty again and the next code goes on by itself too", async () => {
    const { passwordCalls, page } = await openCreateAccount({ config: NEW_LOOK });
    await toCodeStep();
    await typeCode("000000");
    await vi.waitFor(() => expect(alertText()).toContain("That code didn't work"));
    expect(codeInput()?.value).toBe("");
    expect(passwordCalls(SIGN_UP)).toHaveLength(1);

    await typeCode(CODE);

    await vi.waitFor(() => expect(page()).toBe("set_up"));
    expect(passwordCalls(SIGN_UP)).toHaveLength(2);
  });

  it("Given a code is being checked, then Edit waits", async () => {
    let answer = Promise.resolve();
    let release: () => void = () => undefined;
    await openCreateAccount({ config: NEW_LOOK, duringApiCall: () => answer });
    await toCodeStep();
    answer = new Promise((resolve) => {
      release = resolve;
    });

    await typeCode(CODE);
    expect(button("Edit")?.disabled).toBe(true);
    release();
  });

  it("Given the new look, then create an account and its code stand beside the blue panel", async () => {
    await openCreateAccount({ config: NEW_LOOK });
    expect(text()).toContain("Your day, sorted");

    await toCodeStep();
    expect(text()).toContain("Your day, sorted");
  });

  it("Given today's look, when the last digit is typed, then nothing is sent until the button", async () => {
    const { passwordCalls } = await openCreateAccount();
    await toCodeStep();
    await typeCode(CODE);

    expect(text()).not.toContain("It goes on by itself");
    expect(passwordCalls(SIGN_UP)).toEqual([]);
  });
});

describe("code step (B275)", () => {
  it('Given the code step, when it shows, then it has "Enter the code", "Sent to <email> · Edit", 6 code boxes and "Create account"', async () => {
    await openCreateAccount();

    await toCodeStep();

    const boxes = codeInput()?.parentElement?.querySelectorAll("span") ?? [];
    expect(host.querySelector("h1")?.textContent).toBe("Enter the code");
    expect(text()).toContain(`Sent to ${EMAIL}`);
    expect(button("Edit")).toBeDefined();
    expect(boxes).toHaveLength(6);
    expect(codeInput()?.maxLength).toBe(6);
    expect(button("Create account")).toBeDefined();
  });

  it('Given a code was sent less than 30 s ago, when the code step shows, then resend shows the time left; after 30 s, "Resend code" asks `POST /auth/sign-up/codes` again', async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(Date.parse("2026-12-19T10:00:00Z"));
    const { passwordCalls } = await openCreateAccount();
    await toCodeStep();

    await act(async () => {
      vi.advanceTimersByTime(6000);
    });
    const waiting = text();
    await act(async () => {
      vi.advanceTimersByTime(25000);
    });
    await press("Resend code");

    expect(waiting).toContain("0:24");
    await vi.waitFor(() =>
      expect(passwordCalls(CODES)).toEqual([
        { email: EMAIL, password: PASSWORD },
        { email: EMAIL, password: PASSWORD },
      ]),
    );
  });

  it("Given the password is turned down on resend, then the form shows again with the password line", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(Date.parse("2026-12-19T10:00:00Z"));
    const auth: AuthAnswers = {};
    await openCreateAccount({ auth });
    await toCodeStep();
    await act(async () => {
      vi.advanceTimersByTime(31000);
    });

    auth.signUpCode = LEAKED_ANSWER;
    await press("Resend code");

    await vi.waitFor(() => expect(alertText()).toMatch(/data leak/i));
    expect(codeInput()).toBeNull();
    expect(formValues()).toMatchObject({ name: NAME, email: EMAIL, password: PASSWORD });
  });

  it('Given fewer than 6 digits, when "Create account" is pressed, then a line asks for the code and no API call is made', async () => {
    const { passwordCalls } = await openCreateAccount();
    await toCodeStep();

    await createAccountWith("123");

    expect(alertText()).toMatch(/code/i);
    expect(passwordCalls(SIGN_UP)).toEqual([]);
  });

  it('Given the right code, when "Create account" is pressed, then `POST /auth/sign-up` gets the email (trimmed, lower case), code, password and name and the E.164 phone, and the answered session is kept in the tab only', async () => {
    const { passwordCalls, page, tab, local, webSessionCalls, auth } = await openCreateAccount({
      config: STAY_LOGGED_IN,
    });
    await toCodeStep({ name: ` ${NAME} `, email: "Owner@Example.COM", phone: "555-214-0198" });

    await createAccountWith(CODE);

    await vi.waitFor(() => expect(page()).toBe("set_up"));
    expect(passwordCalls(SIGN_UP)).toEqual([
      { email: EMAIL, code: CODE, password: PASSWORD, name: NAME, phone: "+15552140198" },
    ]);
    expect(await auth.getWebAuth().authClient.getSession()).toEqual({
      accessToken: sessionTokenWith(NO_BUSINESS, 1),
      userId: "user-1",
    });
    expect(tab.length).toBeGreaterThan(0);
    expect(Array.from({ length: local.length }, (_, i) => local.key(i))).not.toContainEqual(
      expect.stringMatching(/auth|sb-/),
    );
    expect(webSessionCalls().filter((call) => call.path === "/auth/web-session")).toEqual([]);
  });

  it('Given the right code and the phone left empty, when "Create account" is pressed, then `POST /auth/sign-up` has no phone key', async () => {
    const { passwordCalls, page } = await openCreateAccount();
    await toCodeStep({ phone: "" });

    await createAccountWith(CODE);

    await vi.waitFor(() => expect(page()).toBe("set_up"));
    expect(passwordCalls(SIGN_UP)).toEqual([
      { email: EMAIL, code: CODE, password: PASSWORD, name: NAME },
    ]);
  });

  it("Given the API answers `code_invalid`, when it shows, then the code boxes show the error and empty", async () => {
    const { page } = await openCreateAccount();
    await toCodeStep();

    await createAccountWith("000000");

    await vi.waitFor(() => expect(codeInput()?.getAttribute("aria-invalid")).toBe("true"));
    expect(codeInput()?.value).toBe("");
    expect(page()).toBe("log_in");
  });

  it.each([
    ["too short", "too_short", /at least 10/i],
    ["too long", "too_long", /at most 128/i],
    ["leaked", "leaked", /choose another|pick another/i],
  ])(
    "Given the API answers `password_rejected` (%s), when it shows, then the form shows again with the password line and the other fields kept",
    async (_case, reason, line) => {
      const { page } = await openCreateAccount({
        auth: {
          signUp: {
            status: 422,
            code: "password_rejected",
            details: [{ path: "password", message: reason }],
          },
        },
      });
      await toCodeStep({ phone: "555-214-0198" });

      await createAccountWith(CODE);

      await vi.waitFor(() => expect(field("Password")).not.toBeNull());
      expect(alertText()).toMatch(line);
      expect(codeInput()).toBeNull();
      expect(field("Your name")?.value).toBe(NAME);
      expect(field("Email")?.value).toBe(EMAIL);
      expect(field("Phone (optional)")?.value).toBe("555-214-0198");
      expect(page()).toBe("log_in");
    },
  );

  it.each([
    [
      "the API answers rate_limited",
      { auth: { signUp: { status: 429, code: "rate_limited" } } },
      FEW_MINUTES,
    ],
    ["the API answers 503", { auth: { signUp: { status: 503, code: "auth_unavailable" } } }, RETRY],
    [
      // The answer is lost, so it may have worked (B732).
      "the network fails",
      { auth: { signUp: "network" } },
      /^We can't tell if your password was saved\./,
    ],
    [
      // The account is there and the code is used up: trying again can't work (B696).
      "the session can't be kept",
      { config: { EXPO_PUBLIC_API_URL: API_URL } },
      /^Your password is saved, but we couldn't log you in\. Go back and log in with it\.$/,
    ],
  ] as [string, OpenOptions, RegExp][])(
    'Given %s, when "Create account" is pressed, then the matching line shows and nobody is signed in',
    async (_case, options, line) => {
      const { page, tab, passwordCalls } = await openCreateAccount(options);
      await toCodeStep();

      await createAccountWith(CODE);

      await vi.waitFor(() => expect(alertText()).toMatch(line));
      expect(passwordCalls(SIGN_UP)).toHaveLength(1);
      expect(page()).toBe("log_in");
      expect(tab.length).toBe(0);
    },
  );

  it('Given the code step, when "Edit" is pressed, then the form shows with every field kept', async () => {
    await openCreateAccount();
    await toCodeStep({ phone: "555-214-0198" });

    await press("Edit");

    expect(codeInput()).toBeNull();
    expect(formValues()).toEqual({
      name: NAME,
      email: EMAIL,
      phone: "555-214-0198",
      password: PASSWORD,
    });
  });
});

describe("text and styles (B275)", () => {
  /** Every en text as a whole-line pattern, `{name}` standing for any value. */
  const known = Object.values(en)
    .filter((entry): entry is string => typeof entry === "string")
    .map(
      (word) =>
        new RegExp(
          `^${word
            .split(/\{[a-zA-Z]+\}/)
            .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
            .join(".+")}$`,
        ),
    );

  function wordsOnPage(): string[] {
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    const words: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const word = node.textContent?.trim();
      if (word && !/^(\d|\+\d+)$/.test(word)) words.push(word);
    }
    for (const element of host.querySelectorAll("[placeholder], [aria-label], [title], [alt]")) {
      for (const name of ["placeholder", "aria-label", "title", "alt"]) {
        const value = element.getAttribute(name)?.trim();
        if (value) words.push(value);
      }
    }
    return words;
  }

  function rawColorsOnPage(): string[] {
    const colorName = /color|background|border|outline|fill|stroke|shadow/i;
    return [...host.querySelectorAll<HTMLElement>("[style]")].flatMap((element) =>
      Array.from({ length: element.style.length }, (_, index) => element.style.item(index))
        .filter((name) => colorName.test(name))
        .map((name) => `${name}: ${element.style.getPropertyValue(name)}`)
        .filter((declaration) =>
          /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(|\b(?:white|black|red|green|blue|gray|grey)\b/i.test(
            declaration.replace(/var\([^)]*\)/g, ""),
          ),
        ),
    );
  }

  const notFromT = (words: string[]) =>
    words.filter((word) => word !== EMAIL && !known.some((re) => re.test(word)));

  it("Given the create account and code pages, then every word comes from `t()` and every color from a `tokens.css` variable", async () => {
    await openCreateAccount();
    await press("Email me a code");
    const formWords = wordsOnPage();
    const colors = rawColorsOnPage();
    await fillForm({});
    await press("Email me a code");
    await vi.waitFor(() => expect(codeInput()).not.toBeNull());
    await createAccountWith("12");
    const codeWords = wordsOnPage();
    colors.push(...rawColorsOnPage());

    const leftovers = notFromT([...formWords, ...codeWords]);

    expect(formWords).toContain("Create your account");
    expect(codeWords).toContain("Enter the code");
    expect(leftovers).toEqual([]);
    expect(colors).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-22-2330-log-in-v4
describe("the new look (B449)", () => {
  it("Given create account and its code step, then each shows on the same page look with its phone panel", async () => {
    await openCreateAccount();
    const headline = "See what needs you, then get on with the day.";
    const onForm = text();

    await toCodeStep();

    expect(onForm).toContain(headline);
    expect(text()).toContain(headline);
  });

  it("Given a line for a field (create account), then it shows under that field", async () => {
    await openCreateAccount();
    await fillForm({ email: "not-an-email" });

    await press("Email me a code");

    const id = field("Email")?.getAttribute("aria-describedby") ?? "";
    expect(host.querySelector(`#${CSS.escape(id)}`)?.textContent).toMatch(/full email/i);
    expect(field("Your name")?.getAttribute("aria-invalid")).not.toBe("true");
  });
});

// Spec: agent-os/specs/2026-12-26-1515-lost-answer-sign-up (B732), "Words".
describe("a sign up whose answer is lost (B732)", () => {
  it(`Given a sign up whose answer is lost, when Create account is pressed, then the web stays on the code step and says "${LOST_LINE}"`, async () => {
    const { page, passwordCalls } = await openCreateAccount({ auth: { signUp: "network" } });
    await toCodeStep();

    await createAccountWith(CODE);

    await vi.waitFor(() => expect(alerts()).toEqual([LOST_LINE]));
    expect(host.querySelector('[role="alert"]')?.nextElementSibling).toBe(button("Create account"));
    expect(codeInput()).not.toBeNull();
    expect(page()).toBe("log_in");
    expect(passwordCalls(SIGN_UP)).toHaveLength(1);
  });

  it.each([
    ["a new", EMAIL],
    ["a known", "known@example.com"],
  ])(
    "Given the line for a lost answer (a sign up with %s email), then it never says whether the email has an account",
    async (_case, email) => {
      await openCreateAccount({ auth: { signUp: "network" } });
      await toCodeStep({ email });

      await createAccountWith(CODE);

      await vi.waitFor(() => expect(alerts()).toEqual([LOST_LINE]));
      expect(alertText()).not.toMatch(/account|registered|unknown|already|no such/i);
    },
  );
});
