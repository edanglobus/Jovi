// B134 acceptance: log in by email or username and password, and forgot password, in a real DOM
// with the real Supabase adapter on a stubbed fetch (no network).
// Spec: agent-os/specs/2026-12-19-0730-web-password-login
// Design: design/web/new-team-actions-job-money-insights-and-log-in-web/auth-log-in-no-phone-code.png
import { getHealth } from "@jovi/shared";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  type AuthAnswers,
  CODE,
  CONFIGURED,
  loadPage,
  OWNER,
  PASSWORD,
  PUBLISHABLE_KEY,
  STAY_LOGGED_IN,
  SUPABASE_URL,
  sessionTokenWith,
  stubBrowser,
  TECH,
  type WebSessionAnswers,
} from "../../../test/auth.fake";
import { en } from "../../i18n/en";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const EMAIL = "owner@example.com";
const USERNAME = "maria.locks";
const NEW_PASSWORD = "a-new-password-22";
const LOG_IN = "/auth/password-logins";
const RESET = "/auth/password-resets";
const CONFIRM = "/auth/password-resets/confirm";
// The log in sends this browser's device id (B276), the one value kept in localStorage.
const DEVICE_ID = expect.stringMatching(/^[0-9a-f-]{36}$/);
const localKeys = (local: Storage | { length: number; key(i: number): string | null }) =>
  Array.from({ length: local.length }, (_, index) => local.key(index));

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

const alertText = () =>
  [...host.querySelectorAll('[role="alert"]')].map((each) => each.textContent?.trim()).join(" ");

const codeInput = () => host.querySelector<HTMLInputElement>('input[inputmode="numeric"]');

/** Presses a button the way a person does: a submit button sends its form. */
async function press(text: string) {
  const target = button(text);
  if (!target) throw new Error(`No "${text}" button on the page`);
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
  businesses?: typeof OWNER | typeof TECH;
  auth?: AuthAnswers;
  webSession?: WebSessionAnswers;
  duringApiCall?: () => Promise<void>;
}

async function openLogIn(options: OpenOptions = {}) {
  const browser = stubBrowser({
    businesses: options.businesses,
    auth: options.auth,
    webSession: options.webSession,
    duringApiCall: options.duringApiCall,
  });
  const { auth, api } = await loadPage(options.config ?? CONFIGURED);
  await act(async () => {
    await auth.getWebAuth().sessionStore.start();
  });
  act(() => root.render(<auth.LogInPage />));
  const page = () => auth.pageFor(auth.getWebAuth().sessionStore.state());
  return { ...browser, auth, api, page };
}

async function logInWith(name: string, password: string) {
  await fill("Email or username", name);
  await fill("Password", password);
  await press("Log in");
}

async function tickStayLoggedIn() {
  const box = host.querySelector<HTMLInputElement>('input[type="checkbox"]');
  if (!box) throw new Error("No stay logged in box on the page");
  act(() => box.click());
}

/** The reset step's form, then the code step, for a name. */
async function toCodeStep(name: string) {
  await fill("Email or username", name);
  await press("Forgot password?");
  await press("Email me a code");
  await vi.waitFor(() => expect(codeInput()).not.toBeNull());
}

async function saveNewPassword(code: string, password: string) {
  const boxes = codeInput() as HTMLInputElement;
  await act(async () => type(boxes, code));
  await fill("New password", password);
  await press("Save and log in");
}

/** The retry line: says try again, not the 429 "few minutes" one. */
const RETRY = /try again/i;
const FEW_MINUTES = /few minutes/i;

describe("log in page (B134)", () => {
  it('Given an empty email or username or an empty password, when "Log in" is pressed, then an inline line asks for it and no API call is made', async () => {
    const { passwordCalls } = await openLogIn();

    await logInWith("", PASSWORD);
    const noName = alertText();
    await logInWith(EMAIL, "");
    const noPassword = alertText();

    expect(noName).toMatch(/email or username/i);
    expect(noPassword).toMatch(/password/i);
    expect(passwordCalls(LOG_IN)).toEqual([]);
  });
});

describe("log in answers (B134)", () => {
  it('Given a right email and password, when "Log in" is pressed, then POST /auth/password-logins gets the typed name and password and the answered session is kept', async () => {
    const { passwordCalls, auth, page } = await openLogIn();

    await logInWith(EMAIL, PASSWORD);

    await vi.waitFor(() => expect(page()).toBe("owner"));
    expect(passwordCalls(LOG_IN)).toEqual([
      { name: EMAIL, password: PASSWORD, deviceId: DEVICE_ID },
    ]);
    expect(await auth.getWebAuth().authClient.getSession()).toEqual({
      accessToken: sessionTokenWith(OWNER, 1),
      userId: "user-1",
    });
  });

  it('Given a right username and password, when "Log in" is pressed, then the person is signed in the same way', async () => {
    const { passwordCalls, page } = await openLogIn();

    await logInWith(USERNAME, PASSWORD);

    await vi.waitFor(() => expect(page()).toBe("owner"));
    expect(passwordCalls(LOG_IN)).toEqual([
      { name: USERNAME, password: PASSWORD, deviceId: DEVICE_ID },
    ]);
  });

  it('Given the API answers 422 login_failed, when the page shows it, then one line says the details didn\'t work without saying which part, offers "Forgot password?", clears the password and keeps the name', async () => {
    const { page } = await openLogIn();

    await logInWith(EMAIL, "wrong-password-9");

    await vi.waitFor(() => expect(alertText()).not.toBe(""));
    const line = alertText();
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(line).not.toMatch(/username|email|password is|wrong password|unknown|locked|not found/i);
    expect(button("Forgot password?")).toBeDefined();
    expect(field("Password")?.value).toBe("");
    expect(field("Email or username")?.value).toBe(EMAIL);
    expect(page()).toBe("log_in");
  });

  it('Given a locked name (the API answers the same 422), when "Log in" is pressed, then the page shows the same line as a wrong password', async () => {
    await openLogIn();
    await logInWith(EMAIL, "wrong-password-9");
    await vi.waitFor(() => expect(alertText()).not.toBe(""));
    const wrongLine = alertText();
    act(() => root.unmount());
    root = createRoot(host);
    const { page } = await openLogIn({ auth: { logIn: { status: 422, code: "login_failed" } } });

    await logInWith(EMAIL, PASSWORD);

    await vi.waitFor(() => expect(alertText()).not.toBe(""));
    expect(alertText()).toBe(wrongLine);
    expect(page()).toBe("log_in");
  });

  it("Given the API answers 429 rate_limited, when the page shows it, then it says to try again in a few minutes", async () => {
    const { page } = await openLogIn({ auth: { logIn: { status: 429, code: "rate_limited" } } });

    await logInWith(EMAIL, PASSWORD);

    await vi.waitFor(() => expect(alertText()).toMatch(FEW_MINUTES));
    expect(page()).toBe("log_in");
  });

  it.each([
    ["the API answers 503", { auth: { logIn: { status: 503, code: "auth_unavailable" } } }],
    ["the network fails", { auth: { logIn: "network" } }],
    [
      "there is no API url in config",
      {
        config: {
          EXPO_PUBLIC_SUPABASE_URL: SUPABASE_URL,
          EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
        },
      },
    ],
  ] as [string, OpenOptions][])(
    'Given %s, when "Log in" is pressed, then the retry line shows and nobody is signed in',
    async (_case, options) => {
      const { page, tab } = await openLogIn(options);

      await logInWith(EMAIL, PASSWORD);

      await vi.waitFor(() => expect(alertText()).toMatch(RETRY));
      expect(alertText()).not.toMatch(FEW_MINUTES);
      expect(page()).toBe("log_in");
      expect(tab.length).toBe(0);
    },
  );

  it('Given a log in is being checked, when "Log in" is pressed again, then no second call is made', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { passwordCalls, page } = await openLogIn({ duringApiCall: () => held });
    await fill("Email or username", EMAIL);
    await fill("Password", PASSWORD);

    await press("Log in");
    const submit = host.querySelector<HTMLFormElement>("form");
    await act(async () => submit?.requestSubmit());
    release();

    await vi.waitFor(() => expect(page()).toBe("owner"));
    expect(passwordCalls(LOG_IN)).toHaveLength(1);
  });
});

describe("session (B134, same rules as B97 and B118)", () => {
  it("Given a session from the password log in and the box unticked, when it is kept, then it is written only to the tab's sessionStorage, never to localStorage (only the device id)", async () => {
    const { tab, local, page, webSessionCalls } = await openLogIn({ config: STAY_LOGGED_IN });

    await logInWith(EMAIL, PASSWORD);

    await vi.waitFor(() => expect(page()).toBe("owner"));
    expect(tab.setItem).toHaveBeenCalled();
    expect(tab.length).toBeGreaterThan(0);
    expect(local.setItem.mock.calls.map(([key]) => key)).toEqual(["jovi.device-id"]);
    expect(localKeys(local)).toEqual(["jovi.device-id"]);
    // Only the start call: the cookie refresh on page open is B118's own rule.
    expect(webSessionCalls().filter((call) => call.path === "/auth/web-session")).toEqual([]);
  });

  it("Given a session from the password log in and the box ticked, when it is kept, then its refresh token goes to POST /auth/web-session and nothing is written to the tab", async () => {
    const { tab, local, page, webSessionCalls } = await openLogIn({ config: STAY_LOGGED_IN });
    await tickStayLoggedIn();

    await logInWith(EMAIL, PASSWORD);

    await vi.waitFor(() => expect(page()).toBe("owner"));
    const starts = webSessionCalls().filter((call) => call.path === "/auth/web-session");
    expect(starts).toHaveLength(1);
    expect(starts[0]?.method).toBe("POST");
    expect(starts[0]?.body).toEqual({ refreshToken: "refresh-pw-1" });
    expect(starts[0]?.headers.get("authorization")).toBe(`Bearer ${sessionTokenWith(OWNER, 1)}`);
    expect(tab.length).toBe(0);
    expect(localKeys(local)).toEqual(["jovi.device-id"]);
  });

  it("Given the box ticked and POST /auth/web-session fails, when the log in finishes, then the person is signed in for this tab only", async () => {
    const { tab, local, page } = await openLogIn({
      config: STAY_LOGGED_IN,
      webSession: { start: 503 },
    });
    await tickStayLoggedIn();

    await logInWith(EMAIL, PASSWORD);

    await vi.waitFor(() => expect(page()).toBe("owner"));
    expect(tab.length).toBeGreaterThan(0);
    expect(localKeys(local)).toEqual(["jovi.device-id"]);
  });

  it("Given no Supabase url or key in config, when a session is answered, then it is not kept and the retry line shows (fail closed)", async () => {
    const { tab, page, passwordCalls } = await openLogIn({
      config: { EXPO_PUBLIC_API_URL: API_URL },
    });

    await logInWith(EMAIL, PASSWORD);

    await vi.waitFor(() => expect(alertText()).toMatch(RETRY));
    expect(passwordCalls(LOG_IN)).toHaveLength(1);
    expect(page()).toBe("log_in");
    expect(tab.length).toBe(0);
  });

  it("Given a signed-in owner after a password log in, when getApi() calls a route, then it sends authorization: Bearer <access token>", async () => {
    const { api, page, apiCalls } = await openLogIn();
    await logInWith(EMAIL, PASSWORD);
    await vi.waitFor(() => expect(page()).toBe("owner"));

    await api.getApi().call(getHealth, {});

    expect(apiCalls().at(-1)?.get("authorization")).toBe(`Bearer ${sessionTokenWith(OWNER, 1)}`);
  });
});

describe("owners only (B134)", () => {
  it("Given a person with job.view_all in a business, when the password log in succeeds, then they see the web home page", async () => {
    const { page } = await openLogIn({ businesses: OWNER });

    await logInWith(EMAIL, PASSWORD);

    await vi.waitFor(() => expect(page()).toBe("owner"));
  });

  it('Given a person without job.view_all in any business (a tech), when the password log in succeeds, then they see "use the phone app" and no owner page', async () => {
    const { page } = await openLogIn({ businesses: TECH });

    await logInWith(USERNAME, PASSWORD);

    await vi.waitFor(() => expect(page()).toBe("use_phone_app"));
  });
});

describe("forgot password (B134)", () => {
  it('Given the log in page, when "Forgot password?" is pressed, then the reset step shows with "Email or username" filled with what was typed', async () => {
    await openLogIn();
    await fill("Email or username", USERNAME);

    await press("Forgot password?");

    expect(button("Email me a code")).toBeDefined();
    expect(field("Password")).toBeNull();
    expect(field("Email or username")?.value).toBe(USERNAME);
  });

  it.each([
    ["a known name", EMAIL],
    ["an unknown name", "nobody@example.com"],
  ])(
    'Given a name (%s), when "Email me a code" is pressed, then POST /auth/password-resets gets it and the code step shows, the same for a known and an unknown name',
    async (_case, name) => {
      const { passwordCalls } = await openLogIn();
      await fill("Email or username", name);
      await press("Forgot password?");

      await press("Email me a code");

      await vi.waitFor(() => expect(codeInput()).not.toBeNull());
      expect(passwordCalls(RESET)).toEqual([{ name }]);
      expect(field("New password")).not.toBeNull();
      expect(button("Save and log in")).toBeDefined();
    },
  );

  it('Given an empty name, when "Email me a code" is pressed, then an inline line asks for it and no API call is made', async () => {
    const { passwordCalls } = await openLogIn();
    await press("Forgot password?");

    await press("Email me a code");

    expect(alertText()).toMatch(/email or username/i);
    expect(passwordCalls(RESET)).toEqual([]);
    expect(codeInput()).toBeNull();
  });

  it.each([
    ["resend_too_soon", { status: 429, code: "resend_too_soon" }, /wait/i],
    ["rate_limited", { status: 429, code: "rate_limited" }, FEW_MINUTES],
    ["503", { status: 503, code: "email_unavailable" }, RETRY],
  ] as const)(
    "Given the API answers %s, when a code is asked, then the matching line shows and the step stays open",
    async (_case, answer, line) => {
      await openLogIn({ auth: { reset: answer } });
      await fill("Email or username", EMAIL);
      await press("Forgot password?");

      await press("Email me a code");

      await vi.waitFor(() => expect(alertText()).toMatch(line));
      expect(button("Email me a code")).toBeDefined();
      expect(codeInput()).toBeNull();
    },
  );

  it("Given the code step, when a code was sent less than 30 s ago, then resend shows the time left; after 30 s, resend asks again", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(Date.parse("2026-12-19T10:00:00Z"));
    const { passwordCalls } = await openLogIn();
    await toCodeStep(EMAIL);

    await act(async () => {
      vi.advanceTimersByTime(6000);
    });
    const waiting = host.textContent ?? "";
    await act(async () => {
      vi.advanceTimersByTime(25000);
    });
    const resend = [...host.querySelectorAll<HTMLButtonElement>("button")].find((each) =>
      /resend/i.test(each.textContent ?? ""),
    );
    await act(async () => resend?.click());

    expect(waiting).toContain("0:24");
    expect(resend).toBeDefined();
    await vi.waitFor(() =>
      expect(passwordCalls(RESET)).toEqual([{ name: EMAIL }, { name: EMAIL }]),
    );
  });

  it.each([
    ["under 10", "short-9ch", /at least 10/i],
    ["over 128", "x".repeat(129), /at most 128/i],
  ])(
    'Given a new password %s characters, when "Save and log in" is pressed, then an inline line shows and no API call is made',
    async (_case, password, line) => {
      const { passwordCalls } = await openLogIn();
      await toCodeStep(EMAIL);

      await saveNewPassword(CODE, password);

      expect(alertText()).toMatch(line);
      expect(passwordCalls(CONFIRM)).toEqual([]);
    },
  );

  it('Given the right code and a good password, when "Save and log in" is pressed, then POST /auth/password-resets/confirm gets the name, code and password and the answered session is kept in the tab only', async () => {
    const { passwordCalls, page, tab, local, webSessionCalls } = await openLogIn({
      config: STAY_LOGGED_IN,
    });
    await tickStayLoggedIn();
    await toCodeStep(USERNAME);

    await saveNewPassword(CODE, NEW_PASSWORD);

    await vi.waitFor(() => expect(page()).toBe("owner"));
    // B281: the browser's kept device id goes too, the one value in localStorage.
    expect(passwordCalls(CONFIRM)).toEqual([
      { name: USERNAME, code: CODE, password: NEW_PASSWORD, deviceId: DEVICE_ID },
    ]);
    expect(tab.length).toBeGreaterThan(0);
    expect(localKeys(local)).toEqual(["jovi.device-id"]);
    // Only the start call: the cookie refresh on page open is B118's own rule.
    expect(webSessionCalls().filter((call) => call.path === "/auth/web-session")).toEqual([]);
  });

  it("Given the API answers code_invalid, when it shows, then the code boxes show the error and empty", async () => {
    const { page } = await openLogIn();
    await toCodeStep(EMAIL);

    await saveNewPassword("000000", NEW_PASSWORD);

    await vi.waitFor(() => expect(codeInput()?.getAttribute("aria-invalid")).toBe("true"));
    expect(codeInput()?.value).toBe("");
    expect(page()).toBe("log_in");
  });

  it("Given the API answers password_rejected (leaked), when it shows, then the password line says to pick another", async () => {
    const { page } = await openLogIn({
      auth: { confirm: { status: 422, code: "password_rejected" } },
    });
    await toCodeStep(EMAIL);

    await saveNewPassword(CODE, NEW_PASSWORD);

    await vi.waitFor(() => expect(alertText()).toMatch(/choose another|pick another/i));
    expect(page()).toBe("log_in");
  });

  it('Given the reset or code step, when "Back to log in" is pressed, then the log in step shows', async () => {
    await openLogIn();
    await press("Forgot password?");
    await press("Back to log in");
    const fromReset = { password: field("Password"), logIn: button("Log in") };
    await toCodeStep(EMAIL);

    await press("Back to log in");

    expect(fromReset.password).not.toBeNull();
    expect(fromReset.logIn).toBeDefined();
    expect(field("Password")).not.toBeNull();
    expect(button("Log in")).toBeDefined();
    expect(codeInput()).toBeNull();
  });
});

describe("text and styles (B134)", () => {
  /** Every en text as a whole-line pattern, `{name}` standing for any value. */
  const known = Object.values(en)
    .filter((entry): entry is string => typeof entry === "string")
    .map(
      (text) =>
        new RegExp(
          `^${text
            .split(/\{[a-zA-Z]+\}/)
            .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
            .join(".+")}$`,
        ),
    );

  /** Every piece of text a person can read on the page now. */
  function wordsOnPage(): string[] {
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    const words: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim();
      if (text && !/^\d$/.test(text)) words.push(text);
    }
    for (const element of host.querySelectorAll("[placeholder], [aria-label], [title], [alt]")) {
      for (const name of ["placeholder", "aria-label", "title", "alt"]) {
        const value = element.getAttribute(name)?.trim();
        if (value) words.push(value);
      }
    }
    return words;
  }

  /** Inline color values on the page that are not a tokens.css variable. */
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

  const notFromT = (words: string[]) => words.filter((word) => !known.some((re) => re.test(word)));

  it('Given the log in, reset and "use the phone app" pages, then every word comes from t() and every color from a tokens.css variable, and no logIn.phone.* or logIn.code.* text is left', async () => {
    const { auth } = await openLogIn({ config: STAY_LOGGED_IN });
    const logInWords = wordsOnPage();
    const colors = rawColorsOnPage();
    await fill("Email or username", EMAIL);
    await press("Forgot password?");
    const resetWords = wordsOnPage();
    colors.push(...rawColorsOnPage());
    await press("Email me a code");
    await vi.waitFor(() => expect(codeInput()).not.toBeNull());
    const codeWords = wordsOnPage();
    colors.push(...rawColorsOnPage());
    act(() => root.render(<auth.UsePhoneAppPage />));
    const phoneAppWords = wordsOnPage();
    colors.push(...rawColorsOnPage());

    const leftovers = Object.keys(en).filter(
      (key) => key.startsWith("logIn.phone.") || key.startsWith("logIn.code."),
    );

    expect(logInWords).toContain("Email or username");
    expect(notFromT([...logInWords, ...resetWords, ...codeWords, ...phoneAppWords])).toEqual([]);
    expect(colors).toEqual([]);
    expect(leftovers).toEqual([]);
  });
});

/** The text of the line a field points to with aria-describedby. */
const lineUnder = (labelText: string) => {
  const id = field(labelText)?.getAttribute("aria-describedby");
  return id ? host.querySelector(`#${CSS.escape(id)}`)?.textContent : undefined;
};
const invalid = (labelText: string) => field(labelText)?.getAttribute("aria-invalid") === "true";

// Spec: agent-os/specs/2026-12-22-2330-log-in-v4
describe("where a line shows (B449)", () => {
  it("Given a wrong password, then its line shows under the password field, that field is invalid, and the name field is not", async () => {
    await openLogIn();

    await logInWith(EMAIL, "wrong-password-9");

    await vi.waitFor(() => expect(lineUnder("Password")).toBe(en["logIn.password.wrong"]));
    expect(invalid("Password")).toBe(true);
    expect(invalid("Email or username")).toBe(false);
  });

  it("Given no name typed, when Log in is pressed, then the line shows under the name field", async () => {
    await openLogIn();

    await logInWith("", PASSWORD);

    expect(lineUnder("Email or username")).toBe(en["logIn.password.nameMissing"]);
    expect(invalid("Password")).toBe(false);
  });

  it.each([
    ["a limit", { status: 429, code: "rate_limited" }, FEW_MINUTES],
    ["a lost connection", "network", RETRY],
  ] as [string, AuthAnswers["logIn"], RegExp][])(
    "Given %s, then the line shows above the button and no field is invalid",
    async (_case, logIn, line) => {
      await openLogIn({ auth: { logIn } });

      await logInWith(EMAIL, PASSWORD);

      await vi.waitFor(() => expect(alertText()).toMatch(line));
      expect(host.querySelector('[role="alert"]')?.nextElementSibling).toBe(button("Log in"));
      expect(invalid("Password")).toBe(false);
      expect(invalid("Email or username")).toBe(false);
    },
  );

  it("Given a wrong code, then the line shows under the code boxes", async () => {
    await openLogIn();
    await toCodeStep(EMAIL);

    await saveNewPassword("000000", NEW_PASSWORD);

    await vi.waitFor(() => expect(alertText()).not.toBe(""));
    const id = codeInput()?.getAttribute("aria-describedby") ?? "";
    expect(host.querySelector(`#${CSS.escape(id)}`)?.textContent).toBe(en["logIn.reset.wrongCode"]);
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
  });

  it("Given a new password that is too short, then the line shows under the new password", async () => {
    await openLogIn();
    await toCodeStep(EMAIL);

    await saveNewPassword(CODE, "short-9ch");

    expect(lineUnder("New password")).toBe(en["logIn.newPassword.tooShort"]);
    expect(codeInput()?.getAttribute("aria-invalid")).not.toBe("true");
  });
});

describe("the new look (B449)", () => {
  it("Given the password is shown, when Log in is pressed, then what was typed is sent, as before", async () => {
    const { passwordCalls, page } = await openLogIn();
    await fill("Email or username", EMAIL);
    await fill("Password", PASSWORD);

    await press("Show");
    const shown = field("Password")?.type;
    await press("Log in");

    expect(shown).toBe("text");
    await vi.waitFor(() => expect(page()).toBe("owner"));
    expect(passwordCalls(LOG_IN)).toEqual([
      { name: EMAIL, password: PASSWORD, deviceId: DEVICE_ID },
    ]);
  });

  it("Given the next step opens, then the phone picture stays as it was, with no second fade in", async () => {
    await openLogIn();
    const picture = host.querySelector('img[loading="lazy"]');

    await press("Forgot password?");

    expect(picture).not.toBeNull();
    expect(host.querySelector('img[loading="lazy"]')).toBe(picture);
  });

  it('Given the reset code step, then the title is "Check your email"', async () => {
    await openLogIn();

    await toCodeStep(EMAIL);

    expect(host.querySelector("h1")?.textContent).toBe("Check your email");
  });

  it("Given reset and reset code, then each shows on the same page look with its phone panel", async () => {
    await openLogIn();
    const headline = en["auth.preview.title"];
    await press("Forgot password?");
    const onReset = host.textContent;
    await press("Back to log in");

    await toCodeStep(EMAIL);

    expect(onReset).toContain(headline);
    expect(host.textContent).toContain(headline);
  });
});

// Spec: agent-os/specs/2026-12-26-1515-lost-answer-sign-up (B732), "Words".
describe("a reset whose answer is lost (B732)", () => {
  const LOST_LINE =
    "We can't tell if your password was saved. Go back and log in with it. If that doesn't work, ask for a new code.";

  it("Given a reset whose answer is lost, when Save and log in is pressed, then the web stays on the code step and says the same line", async () => {
    const { page, passwordCalls } = await openLogIn({ auth: { confirm: "network" } });
    await toCodeStep(EMAIL);

    await saveNewPassword(CODE, NEW_PASSWORD);

    await vi.waitFor(() => expect(alertText()).toBe(LOST_LINE));
    expect(host.querySelector('[role="alert"]')?.nextElementSibling).toBe(
      button("Save and log in"),
    );
    expect(codeInput()).not.toBeNull();
    expect(invalid("New password")).toBe(false);
    expect(page()).toBe("log_in");
    expect(passwordCalls(CONFIRM)).toHaveLength(1);
  });

  it.each([
    ["a known", EMAIL],
    ["an unknown", "nobody@example.com"],
  ])(
    "Given the line for a lost answer (a reset with %s email), then it never says whether the email has an account",
    async (_case, name) => {
      await openLogIn({ auth: { confirm: "network" } });
      await toCodeStep(name);

      await saveNewPassword(CODE, NEW_PASSWORD);

      await vi.waitFor(() => expect(alertText()).toBe(LOST_LINE));
      expect(alertText()).not.toMatch(/account|registered|unknown|already|no such/i);
    },
  );
});

// Spec: agent-os/specs/2026-12-26-2050-reset-saved-words (B744), "Words".
describe("a reset that saved the password says so (B744)", () => {
  const SAVED_LINE =
    "Your password is saved, but we couldn't log you in. Go back and log in with it.";

  it('Given a reset that the API answers with `password_saved`, when Save and log in is pressed, then the web stays on the code step and says "Your password is saved, but we couldn\'t log you in. Go back and log in with it." above the button', async () => {
    const { page, passwordCalls } = await openLogIn({
      auth: { confirm: { status: 503, code: "password_saved" } },
    });
    await toCodeStep(EMAIL);

    await saveNewPassword(CODE, NEW_PASSWORD);

    await vi.waitFor(() => expect(alertText()).toBe(SAVED_LINE));
    expect(host.querySelector('[role="alert"]')?.nextElementSibling).toBe(
      button("Save and log in"),
    );
    expect(codeInput()).not.toBeNull();
    expect(page()).toBe("log_in");
    expect(passwordCalls(CONFIRM)).toHaveLength(1);
  });

  it('Given a reset that the API answers with `auth_unavailable`, then web says "We couldn\'t finish. Try again.", never that the password is saved', async () => {
    await openLogIn({ auth: { confirm: { status: 503, code: "auth_unavailable" } } });
    await toCodeStep(EMAIL);

    await saveNewPassword(CODE, NEW_PASSWORD);

    await vi.waitFor(() => expect(alertText()).toBe("We couldn't finish. Try again."));
    expect(host.textContent).not.toContain("password is saved");
  });
});
