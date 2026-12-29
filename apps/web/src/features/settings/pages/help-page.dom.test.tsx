// Spec: agent-os/specs/2026-12-22-2308-help-screens (B328), the web page in happy-dom over a fake API.
// Assumed markup: `HelpPage` from the feature door; each question is a button with `aria-expanded`;
// Email us is a `mailto:` link; one textarea and a "Send" button; lines that appear are in a
// `role="status"`, `role="alert"` or `aria-live` box. The commit is
// `__BUILD_COMMIT__`, which vite.config.ts puts in the build, read when the page is drawn.
import {
  feedbackInputSchema,
  INVITE_DAYS,
  PRODUCT_NAME,
  type RouteContract,
  sendFeedback,
} from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HelpPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const BRIGHT_HOME = "0193b6a0-7c00-7000-8000-00000000000a";
const FAST_FIX = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER = [
  "job.close",
  "business.manage",
  "team.manage",
  "settlement.manage",
  "export.run",
  "job.view_all",
] as const;
const TECH = ["job.accept", "balance.view_own"] as const;
const SUPPORT = "support@example.com";

type Body = { text: string; screen: string; appVersion: string; device: string };
type Input = { params: { businessId: string }; body: Body; idempotencyKey?: string };
type Answer =
  | { ok: true; value: unknown }
  | { ok: false; status?: number; error: { code: string; message: string } };
const sent: Answer = {
  ok: true,
  value: { feedback: { id: BRIGHT_HOME, createdAt: "2026-12-22T15:00:00.000Z" } },
};
const fail = (status: number, code: string): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});
const noAnswer: Answer = {
  ok: false,
  error: { code: "service_unavailable", message: "Can't reach the API" },
};

const api = vi.hoisted(() => ({
  call: async (_route: unknown, _input: unknown): Promise<unknown> => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({ call: (route: unknown, input: unknown) => api.call(route, input) }),
}));
const auth = vi.hoisted(() => ({
  businesses: {} as Record<string, readonly string[]>,
  userId: "user-avi" as string | null,
  run: 0,
}));
vi.mock("../../auth", () => ({
  useBusinesses: () => auth.businesses,
  useUserId: () => auth.userId,
  getWebAuth: () => ({ sessionRun: { current: () => auth.run, subscribe: () => () => undefined } }),
  logOut: async () => undefined,
}));
const config = vi.hoisted(() => ({
  supportEmail: undefined as string | undefined,
  newLook: "off",
}));
vi.mock("../../../config", () => ({
  getConfig: () => ({
    EXPO_PUBLIC_APP_ENV: "local",
    EXPO_PUBLIC_API_URL: "https://api.example.com",
    EXPO_PUBLIC_SUPPORT_EMAIL: config.supportEmail,
    EXPO_PUBLIC_NEW_LOOK: config.newLook,
  }),
}));
const legal = vi.hoisted(() => ({
  pages: { areLive: false, terms: "/terms", privacy: "/privacy" },
}));
vi.mock("@jovi/shared", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@jovi/shared")>()),
  LEGAL_PAGES: legal.pages,
}));

let calls: { id: string; input: Input }[] = [];
let answers: Answer[] = [];
let held: Promise<void> | undefined;

function hold() {
  let release: () => void = () => undefined;
  held = new Promise<void>((resolve) => {
    release = resolve;
  });
  return async () => {
    held = undefined;
    release();
    await settle();
  };
}

let host: HTMLElement;
let root: Root;
let redraw: () => void;

const settle = async (ms = 5) => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }
};
async function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rootRoute = createRootRoute();
  const page = createRoute({
    getParentRoute: () => rootRoute,
    path: "/settings/help",
    // A new element each time, so `redraw` draws the page again.
    component: () => <HelpPage />,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ["/settings/help"] }),
  });
  let drawn = 0;
  redraw = () => {
    drawn += 1;
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <RouterProvider router={router as never} context={{ drawn } as never} />
        </QueryClientProvider>,
      ),
    );
  };
  redraw();
  await settle();
}

const squeeze = (value: string) => value.replace(/\s+/g, " ").trim();
/** What a person can see: hidden parts are left out. */
const visible = (node: Node | null | undefined): string => {
  if (!node) return "";
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  const element = node as HTMLElement;
  if (element.hidden || element.style?.display === "none") return "";
  return [...element.childNodes].map(visible).join(" ");
};
const shown = () => squeeze(visible(document.body));
/** Lines a screen reader reads out on its own. */
const readOut = () =>
  squeeze(
    [...document.querySelectorAll('[role="status"], [role="alert"], [aria-live]')]
      .map(visible)
      .join(" "),
  );
const questions = () => [...host.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")];
const question = (words: string) =>
  questions().find((one) => squeeze(one.textContent ?? "").startsWith(words));
const field = () => {
  const one = host.querySelector("textarea");
  if (!one) throw new Error("no feedback field");
  return one;
};
const sendButton = () => {
  const one = [...host.querySelectorAll("button")].find((b) =>
    /^Send(ing.*)?$/.test(squeeze(b.textContent ?? "")),
  );
  if (!one) throw new Error("no Send button");
  return one;
};
const isOff = (button: HTMLButtonElement) =>
  button.disabled || button.getAttribute("aria-disabled") === "true";
const link = (href: string) => host.querySelector<HTMLAnchorElement>(`a[href="${href}"]`);

async function press(target: HTMLElement | null | undefined) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}
async function type(value: string) {
  const target = field();
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(target, value);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}
async function write(value: string) {
  await type(value);
  await press(sendButton());
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-22T15:00:00Z"));
  vi.stubGlobal("__BUILD_COMMIT__", "a1b2c3d");
  auth.businesses = { [BRIGHT_HOME]: OWNER };
  auth.userId = "user-avi";
  auth.run = 0;
  config.supportEmail = SUPPORT;
  config.newLook = "off";
  legal.pages.areLive = false;
  calls = [];
  answers = [];
  held = undefined;
  api.call = async (route, input) => {
    const { id, body } = route as RouteContract;
    calls.push({ id, input: input as Input });
    // As the real client: what the contract refuses never leaves.
    if (!body?.safeParse((input as Input).body).success) return fail(400, "validation_failed");
    const answer = answers.shift() ?? sent;
    await held;
    return answer;
  };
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

describe("Getting there (B328)", () => {
  it("Given web Settings, when the Help tab is pressed, then `/settings/help` opens with Help marked as the current tab", async () => {
    await show();

    const current = host.querySelector('nav [aria-current="page"]');

    expect(current?.textContent).toBe("Help");
    expect(current?.getAttribute("href")).toBe("/settings/help");
  });
});

// Spec: agent-os/specs/2026-12-26-1505-owner-no-split-rest (B710). The phone's help test has the same words.
const SPLIT_ANSWER =
  "Parts are paid back first, to whoever paid for them. The rest is split by the tech's percent. A percent set on the job counts first, then the job type's, then the tech's own, then the business default. When an owner does the job, there is no split: all of it goes to the business.";

describe("Common questions (B328)", () => {
  it("Given an owner, then the web lists invite, split, settle, estimate, export and offline", async () => {
    await show();

    expect(questions().map((one) => squeeze(one.textContent ?? ""))).toEqual([
      "How do I invite a tech?",
      "How is the money split worked out?",
      "How do I settle up with a tech?",
      "How do I send an estimate?",
      "How do I export my jobs to Excel?",
      "Can a tech close a job without internet?",
    ]);
  });

  it("Given a closed question, when it is pressed, then its answer shows under it and it reads as expanded; pressed again, it closes", async () => {
    await show();
    const words = SPLIT_ANSWER;
    const split = () => question("How is the money split worked out?");
    const closed = [split()?.getAttribute("aria-expanded"), shown().includes(words)];

    await press(split());
    const open = [split()?.getAttribute("aria-expanded"), shown().includes(words)];
    const isUnder = shown().indexOf(words) > shown().indexOf("money split worked out?");
    const isBeforeNext = shown().indexOf(words) < shown().indexOf("How do I settle up");
    await press(split());

    expect(closed).toEqual(["false", false]);
    expect(open).toEqual(["true", true]);
    expect([isUnder, isBeforeNext]).toEqual([true, true]);
    expect(split()?.getAttribute("aria-expanded")).toBe("false");
    expect(shown()).not.toContain(words);
  });

  it("Given `INVITE_DAYS`, then the invite answer says that number of days", async () => {
    await show();

    await press(question("How do I invite a tech?"));

    expect(shown()).toContain("Go to Team and press Invite a tech.");
    expect(shown()).toContain(`works once, for ${INVITE_DAYS} days`);
  });

  it(`Given every question and answer, then none names a trade, and none says "${PRODUCT_NAME}"`, async () => {
    await show();

    for (const one of questions()) await press(one);
    const all = shown();

    expect(questions()).toHaveLength(6);
    expect(all).toContain("press Send by email");
    expect(all).toContain("Export to Excel");
    expect(all).toContain("press Invite a tech");
    expect(all).not.toMatch(/locksmith|\blocks?\b|rekey|plumb|electric|hvac|clean/i);
    expect(all).not.toContain(PRODUCT_NAME);
    expect(all).not.toContain("Jovi");
  });
});

describe("Email us (B328)", () => {
  it("Given a support address in the config, then Email us opens `mailto:` to it, the address shows, and nothing says how soon we answer", async () => {
    await show();

    const email = link(`mailto:${SUPPORT}`);

    expect(email?.textContent).toContain("Email us");
    expect(shown()).toContain(SUPPORT);
    expect(shown()).not.toMatch(/business day|we answer|we reply|within (one|\d)/i);
  });

  it("Given no support address, then there is no Email us and no address, and Send feedback still shows", async () => {
    config.supportEmail = undefined;

    await show();
    await write("Hello");

    expect(host.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(shown()).not.toMatch(/Email us|@|business day/i);
    expect(shown()).toContain("Send feedback");
    expect(calls).toHaveLength(1);
  });
});

describe("Send feedback (B328)", () => {
  // Spec: agent-os/specs/2026-12-25-1947-help-and-email-limit (B493)
  it('Given web Help, then "Your app version and browser details go with it." shows with the feedback field and is its description for a screen reader', async () => {
    await show();

    const line = document.getElementById(field().getAttribute("aria-describedby") ?? "");

    expect(shown()).toContain("Your app version and browser details go with it.");
    expect(squeeze(visible(line))).toBe("Your app version and browser details go with it.");
    expect(calls).toEqual([]);
  });

  it("Given text, when Send is pressed, then `sendFeedback` gets the text, the screen `settings/help`, the version and the device, for the shown business", async () => {
    auth.businesses = { [BRIGHT_HOME]: TECH, [FAST_FIX]: OWNER };
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Macintosh) Safari/605");
    await show();

    await write("The map is slow");

    expect(calls).toEqual([
      {
        id: sendFeedback.id,
        input: expect.objectContaining({
          params: { businessId: FAST_FIX },
          body: {
            text: "The map is slow",
            screen: "settings/help",
            appVersion: "1.0.0+a1b2c3d",
            device: "(Macintosh) Safari/605",
          },
          idempotencyKey: expect.any(String),
        }),
      },
    ]);
  });

  it('Given it was sent, then "Thanks. We got your feedback." shows and is read aloud, and the field is empty', async () => {
    await show();

    await write("The map is slow");

    expect(shown()).toContain("Thanks. We got your feedback.");
    expect(readOut()).toContain("Thanks. We got your feedback.");
    expect(field().value).toBe("");
  });

  it.each(["", "   ", " \n "])(
    "Given an empty or only-spaces text (%j), then Send can't be pressed",
    async (value) => {
      await show();

      await type(value);
      const off = isOff(sendButton());
      await press(sendButton());

      expect(off).toBe(true);
      expect(calls).toEqual([]);
    },
  );

  it("Given a trimmed text of 2000 characters, then it is sent", async () => {
    await show();

    await write(`  ${"a".repeat(2_000)}  `);

    expect(calls[0]?.input.body.text).toBe("a".repeat(2_000));
    expect(shown()).toContain("Thanks.");
  });

  it("Given a text with 2001, then an error says how many to cut, nothing is sent and the text stays", async () => {
    await show();
    const long = "a".repeat(2_001);

    await write(long);

    expect(readOut()).toMatch(/\b1 character/);
    expect(field().value).toBe(long);
    expect(calls).toEqual([]);
  });

  it("Given pasted text with `\\r\\n` or a control character, when it is sent, then the lines stay, the control character is gone and the contract accepts it", async () => {
    await show();

    await write("first\r\nsec\u0000ond\u009f\n\tthird");

    const body = calls[0]?.input.body;
    expect(body?.text).toBe("first\nsec ond \n\tthird");
    expect(feedbackInputSchema.safeParse(body).success).toBe(true);
    expect(shown()).toContain("Thanks.");
  });

  it("Given Send is pressed twice fast, then one call is made, and Send is busy until the answer", async () => {
    await show();
    await type("Hello");
    const release = hold();
    const button = sendButton();

    act(() => {
      button.click();
      button.click();
    });
    await settle();
    const isBusy = isOff(sendButton()) || sendButton().getAttribute("aria-busy") === "true";
    await press(sendButton());
    const made = calls.length;
    await release();

    expect(isBusy).toBe(true);
    expect(made).toBe(1);
    expect(shown()).toContain("Thanks.");
  });

  it.each([
    [
      'Given a 429, then "You\'ve sent a lot of feedback. Try again later." shows and the text stays',
      fail(429, "rate_limited"),
      "You've sent a lot of feedback. Try again later.",
    ],
    [
      'Given a refusal (404), then "We couldn\'t send it. Try again." shows and the text stays',
      fail(404, "not_found"),
      "We couldn't send it. Try again.",
    ],
    [
      'Given a 5xx, when Send is pressed, then "We couldn\'t check that it was sent. Try again." shows and the text stays',
      fail(500, "internal_error"),
      "We couldn't check that it was sent. Try again.",
    ],
  ])("%s", async (_, answer, message) => {
    answers = [answer];
    await show();

    await write("Hello");

    expect(readOut()).toContain(message);
    expect(field().value).toBe("Hello");
    expect(shown()).not.toContain("Thanks.");
  });

  it("Given no answer comes, when Send is pressed, then a line says we couldn't check that it was sent, the text stays, and nothing is sent later by itself", async () => {
    answers = [noAnswer];
    await show();

    await write("Hello");
    await settle(120_000);

    expect(readOut()).toContain("We couldn't check that it was sent. Try again.");
    expect(shown()).not.toMatch(/nothing was sent|couldn't send/i);
    expect(field().value).toBe("Hello");
    expect(calls).toHaveLength(1);
  });

  it("Given a lost answer, when the same text is sent again, then it has the same Idempotency-Key; given changed text or a new message, then a new key", async () => {
    answers = [noAnswer, noAnswer];
    await show();

    await write("Hello");
    await press(sendButton());
    await write("Hello again");
    await write("Hello again");

    const [first, retry, changed, next] = calls.map((one) => one.input.idempotencyKey);
    expect(calls).toHaveLength(4);
    expect(first).toEqual(expect.any(String));
    expect(retry).toBe(first);
    expect(changed).not.toBe(retry);
    expect(next).not.toBe(changed);
  });

  it.each([
    ["logs out", null],
    ["changes", "user-mike"],
  ])(
    "Given the person %s while it sends, then nothing of the answer shows to the next person",
    async (_, userId) => {
      await show();
      await type("Hello from Avi");
      const release = hold();
      await press(sendButton());

      auth.userId = userId;
      auth.run += 1;
      redraw();
      await settle();
      await release();

      expect(calls).toHaveLength(1);
      expect(shown()).not.toContain("Thanks.");
      expect(host.querySelector("textarea")?.value ?? "").toBe("");
    },
  );
});

describe("Version, Terms and Privacy (B328)", () => {
  it('Given a web build with commit `a1b2c3d`, then the web shows "1.0.0 (a1b2c3d)"', async () => {
    await show();

    expect(shown()).toContain("1.0.0 (a1b2c3d)");
  });

  it('Given a web build without a commit, then the web shows "1.0.0"', async () => {
    vi.stubGlobal("__BUILD_COMMIT__", "");

    await show();
    await write("Hello");

    expect(shown()).toContain("1.0.0");
    expect(shown()).not.toContain("1.0.0 (");
    expect(calls[0]?.input.body.appVersion).toBe("1.0.0");
  });

  it.each(["", "Mozilla/5.0 ", `Mozilla/5.0 ${"x".repeat(400)}`, "Mozilla/5.0 (X11)\u0000\nLinux"])(
    "Given a device text that is empty, over 120 characters or holds control characters (%#), then what is sent passes the contract",
    async (agent) => {
      vi.spyOn(navigator, "userAgent", "get").mockReturnValue(agent);
      await show();

      await write("Hello");

      expect(feedbackInputSchema.safeParse(calls[0]?.input.body).success).toBe(true);
      expect(shown()).toContain("Thanks.");
    },
  );

  it("Given the legal pages are not live, then no Terms or Privacy row shows, only the version", async () => {
    await show();

    expect(link("/terms")).toBeNull();
    expect(link("/privacy")).toBeNull();
    expect(shown()).not.toMatch(/Terms|Privacy/);
    expect(shown()).toContain("1.0.0 (a1b2c3d)");
  });

  it("Given they are live, then both rows open `/terms` and `/privacy`", async () => {
    legal.pages.areLive = true;

    await show();

    expect(link("/terms")?.textContent).toMatch(/Terms/);
    expect(link("/privacy")?.textContent).toMatch(/Privacy/);
  });
});

describe("Looks (B328)", () => {
  it("Given a wide web window, then questions sit beside contact and About; given 390 px, then they stack with nothing cut off", async () => {
    await show();

    const first = questions()[0];
    const send = field();
    // The box that holds both sides: one column when narrow, two when there is room.
    let box: HTMLElement | null = first ?? null;
    while (box && !box.contains(send)) box = box.parentElement;
    const folds = `${box?.getAttribute("style") ?? ""} ${box?.className ?? ""}`;

    expect(first).toBeDefined();
    expect(folds).toMatch(/auto-fit[^;]*min\(\d+px, 100%\)|@min-\[\d+px\]:/);
    expect(shown().indexOf("How do I invite a tech?")).toBeLessThan(shown().indexOf("Email us"));
    expect(shown().indexOf("Email us")).toBeLessThan(shown().indexOf("1.0.0"));
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B916).
  it("Given the new look, then Contact us is a group as the others, and still sends", async () => {
    config.newLook = "on";
    await show();

    const group = field().closest("section");
    await type("The map is slow");
    await press(sendButton());

    expect(group?.querySelector("h2")?.textContent).toBe("Contact us");
    expect(group?.querySelector("ul")?.contains(field())).toBe(true);
    expect(calls.map(({ id }) => id)).toEqual(["sendFeedback"]);
  });
});
