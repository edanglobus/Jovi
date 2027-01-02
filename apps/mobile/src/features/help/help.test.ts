// Spec: agent-os/specs/2026-12-22-2308-help-screens (B328), the phone. The screen's logic is plain
// .ts (help.ts); route files and the screen's wiring are checked on disk.
// Assumed: `createHelp(deps)` gives `view()`, `subscribe`, `setText`, `send` and `emailUs`.
import {
  type ApiClient,
  type ApiResult,
  type BusinessActions,
  feedbackInputSchema,
  INVITE_DAYS,
  LEGAL_PAGES,
  PRODUCT_NAME,
  type RouteContract,
  type SessionState,
  sendFeedback,
} from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRoutes, leave, open, seen, start } from "../../../test/screen.fake";
import HelpRoute from "../../app/help";
import { createHelp } from "./help";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../brand", () => ({ AppLogo: "AppLogo", Mascot: "Mascot" }));
// Native parts: node has none.
vi.mock("./app-version", () => ({
  appVersion: () => ({ version: "1.0.0", build: "42" }),
  deviceName: () => "iPhone 15, iOS 18.2",
}));
vi.mock("../../config", () => ({
  config: { EXPO_PUBLIC_API_URL: "https://api.example.com" },
}));

// The real switch, set per test: `legalUrls` reads the same object (B325).
const legal = { pages: LEGAL_PAGES as { areLive: boolean } };

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
/** The file's text; a file that is not there yet is empty. */
const read = (path: string, dir: URL) => {
  const url = new URL(path, dir);
  return fs.existsSync(url) ? fs.readFileSync(url, "utf8") : "";
};

const BRIGHT_HOME = "0193b6a0-7c00-7000-8000-00000000000a";
const FAST_FIX = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER = [
  "team.manage",
  "settlement.manage",
  "export.run",
  "job.view_all",
  "job.close",
] as const;
const TECH = ["job.accept", "balance.view_own"] as const;
const SUPPORT = "support@example.com";

type Answer = ApiResult<unknown>;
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

type Input = {
  params: { businessId: string };
  body: { text: string; screen: string; appVersion: string; device: string };
  idempotencyKey?: string;
};

function setUp(
  given: {
    businesses?: BusinessActions;
    supportEmail?: string | undefined;
    build?: string | null;
    device?: string;
    answers?: Answer[];
    openUrl?: () => Promise<void>;
  } = {},
) {
  const calls: { id: string; input: Input }[] = [];
  const answers = [...(given.answers ?? [])];
  const holds: Promise<void>[] = [];
  const call = vi.fn(async (route: RouteContract, input: Input) => {
    calls.push({ id: route.id, input });
    // As the real client: what the contract refuses never leaves.
    if (!route.body?.safeParse(input.body).success) return fail(400, "validation_failed");
    await holds[0];
    return answers.shift() ?? sent;
  });
  let session = {
    status: "signed_in",
    session: { userId: "user-dani", accessToken: "t" },
  } as unknown as SessionState;
  let keys = 0;
  const openUrl = vi.fn(given.openUrl ?? (async () => undefined));
  const help = createHelp({
    api: { call: call as unknown as ApiClient["call"] },
    userId: "user-dani",
    session: { state: () => session },
    businesses: given.businesses ?? { [BRIGHT_HOME]: OWNER },
    supportEmail: "supportEmail" in given ? given.supportEmail : SUPPORT,
    apiUrl: "https://api.example.com",
    app: { version: "1.0.0", build: "build" in given ? (given.build ?? null) : "42" },
    device: given.device ?? "iPhone 15, iOS 18.2",
    newKey: () => {
      keys += 1;
      return `key-${keys}`;
    },
    openUrl,
  });
  const feedback = () => {
    const one = help.view().feedback;
    if (!one) throw new Error("no Send feedback");
    return one;
  };
  const write = async (text: string) => {
    help.setText(text);
    await help.send();
  };
  /** Answers wait until the returned function runs. */
  const hold = () => {
    let release: () => void = () => undefined;
    holds.push(
      new Promise<void>((resolve) => {
        release = resolve;
      }),
    );
    return () => {
      holds.length = 0;
      release();
    };
  };
  const signIn = (userId: string | null) => {
    session = (userId
      ? { status: "signed_in", session: { userId, accessToken: "t" } }
      : { status: "signed_out" }) as unknown as SessionState;
  };
  return { help, calls, openUrl, feedback, write, hold, signIn };
}

const questionKeys = (phone: ReturnType<typeof setUp>) =>
  phone.help.view().questions.map((one) => one.key);
const allText = (phone: ReturnType<typeof setUp>) => JSON.stringify(phone.help.view());

afterEach(() => {
  legal.pages.areLive = false;
});

// Spec: agent-os/specs/2026-12-26-1505-owner-no-split-rest (B710). The web's help-page test has the same words.
const SPLIT_ANSWER =
  "Parts are paid back first, to whoever paid for them. The rest is split by the tech's percent. A percent set on the job counts first, then the job type's, then the tech's own, then the business default. When an owner does the job, there is no split: all of it goes to the business.";

describe("Common questions (B328)", () => {
  it("Given an owner, then the phone lists invite, split, settle, estimate (B539) and offline", () => {
    const phone = setUp();

    const { questions } = phone.help.view();

    expect(questions.map((one) => one.key)).toEqual([
      "invite",
      "split",
      "settle",
      "estimate",
      "offline",
    ]);
    expect(questions.map((one) => one.question)).toEqual([
      "How do I invite a tech?",
      "How is the money split worked out?",
      "How do I settle up with a tech?",
      "How do I send an estimate?",
      "Can I close a job without internet?",
    ]);
    expect(questions.map((one) => one.answer)).toEqual([
      expect.stringMatching(/^Go to Me, press your business, then Invite a tech\./),
      SPLIT_ANSWER,
      expect.stringMatching(/then Settle up\./),
      expect.stringMatching(/^Open the job/),
      expect.stringMatching(/^Yes, if the job is already open on your phone\./),
    ]);
    expect(read("screens/HelpScreen.tsx", new URL("./", import.meta.url))).toContain(
      "<DisclosureRow",
    );
  });

  it("Given Help's answer on inviting, then it says to go to Me, tap your business, then Invite a tech", () => {
    const phone = setUp();

    const invite = phone.help.view().questions.find((one) => one.key === "invite");

    expect(invite?.answer).toContain("Go to Me, press your business, then Invite a tech.");
  });

  it("Given `INVITE_DAYS`, then the invite answer says that number of days", () => {
    const phone = setUp();

    const invite = phone.help.view().questions.find((one) => one.key === "invite");

    expect(invite?.answer).toContain(`works for ${INVITE_DAYS} days`);
    // Whoever holds the link joins, since B130.
    expect(invite?.answer).not.toContain("only for that number");
  });

  // Spec: agent-os/specs/2026-12-24-0643-phone-estimates (B539)
  it("Given a person with `job.close`, when Help opens on the phone, then \"How do I send an estimate?\" shows, and its answer names the phone's own buttons; without `job.close` it doesn't show", () => {
    const tech = setUp({ businesses: { [BRIGHT_HOME]: [...TECH, "job.close"] } });
    const without = setUp({ businesses: { [BRIGHT_HOME]: TECH } });

    const estimate = tech.help.view().questions.find((one) => one.key === "estimate");

    expect(questionKeys(tech)).toEqual(["split", "estimate", "offline"]);
    expect(estimate?.question).toBe("How do I send an estimate?");
    for (const button of ["Create estimate", "Save draft", "Send by email"]) {
      expect(estimate?.answer).toContain(button);
    }
    expect(allText(without)).not.toMatch(/estimate/i);
  });

  it(`Given every question and answer, then none names a trade, and none says "${PRODUCT_NAME}"`, () => {
    const phone = setUp();

    const texts = phone.help.view().questions.flatMap((one) => [one.question, one.answer]);

    expect(texts).toHaveLength(10);
    for (const words of texts) {
      expect(words).not.toMatch(/locksmith|\blocks?\b|rekey|plumb|electric|hvac|clean/i);
      expect(words).not.toContain(PRODUCT_NAME);
      expect(words).not.toContain("Jovi");
    }
  });
});

describe("Email us (B328)", () => {
  it("Given a support address in the config, then Email us opens `mailto:` to it, the address shows, and nothing says how soon we answer", async () => {
    const phone = setUp();

    const { email } = phone.help.view();
    await phone.help.emailUs();

    expect(email).toMatchObject({ address: SUPPORT, button: "Email us", failed: null });
    expect(phone.openUrl).toHaveBeenCalledWith(`mailto:${SUPPORT}`);
    expect(allText(phone)).not.toMatch(/business day|we answer|we reply|within (one|\d)/i);
  });

  it("Given no support address, then there is no Email us and no address, and Send feedback still shows", () => {
    const phone = setUp({ supportEmail: undefined });

    const view = phone.help.view();

    expect(view.email).toBeNull();
    expect(view.feedback).not.toBeNull();
    expect(allText(phone)).not.toMatch(/Email us|@|business day/i);
  });

  it("Given the phone can't open an email app, when Email us is tapped, then a line says so and names the address", async () => {
    const phone = setUp({
      openUrl: async () => {
        throw new Error("no app for mailto");
      },
    });

    await phone.help.emailUs();

    expect(phone.help.view().email?.failed).toMatch(/email app/i);
    expect(phone.help.view().email?.failed).toContain(SUPPORT);
  });
});

describe("Send feedback (B328)", () => {
  it("Given text, when Send is pressed, then `sendFeedback` gets the text, the screen `me/help`, the version and the device, for the person's first business", async () => {
    const phone = setUp({ businesses: { [FAST_FIX]: OWNER, [BRIGHT_HOME]: TECH } });

    await phone.write("The map is slow");

    expect(phone.calls).toEqual([
      {
        id: sendFeedback.id,
        input: expect.objectContaining({
          params: { businessId: BRIGHT_HOME },
          body: {
            text: "The map is slow",
            screen: "me/help",
            appVersion: "1.0.0+42",
            device: "iPhone 15, iOS 18.2",
          },
          idempotencyKey: expect.any(String),
        }),
      },
    ]);
  });

  it('Given it was sent, then "Thanks. We got your feedback." shows and is read aloud, and the field is empty', async () => {
    const phone = setUp();

    await phone.write("The map is slow");

    expect(phone.feedback()).toMatchObject({
      sent: "Thanks. We got your feedback.",
      text: "",
      error: null,
    });
    // `announce` reads the line out on the phone.
    expect(read("components/ContactCard.tsx", new URL("./", import.meta.url))).toMatch(
      /<FormNote announce>\{feedback\.sent\}/,
    );
  });

  it.each(["", "   ", " \n \r\n "])(
    "Given an empty or only-spaces text (%j), then Send can't be pressed",
    async (text) => {
      const phone = setUp();

      await phone.write(text);

      expect(phone.feedback().canSend).toBe(false);
      expect(phone.calls).toEqual([]);
    },
  );

  it("Given a trimmed text of 2000 characters, then it is sent", async () => {
    const phone = setUp();

    await phone.write(`  ${"a".repeat(2_000)}  `);

    expect(phone.calls[0]?.input.body.text).toBe("a".repeat(2_000));
    expect(phone.feedback().error).toBeNull();
  });

  it("Given a text with 2001, then an error says how many to cut, nothing is sent and the text stays", async () => {
    const phone = setUp();
    const long = "a".repeat(2_001);

    await phone.write(long);

    expect(phone.feedback().error).toMatch(/\b1\b/);
    expect(phone.feedback().error).toMatch(/cut|shorten|remove|too long/i);
    expect(phone.feedback().text).toBe(long);
    expect(phone.calls).toEqual([]);
  });

  it("Given pasted text with `\\r\\n` or a control character, when it is sent, then the lines stay, the control character is gone and the contract accepts it", async () => {
    const phone = setUp();

    await phone.write("first\r\nsec\u0000ond\u009f\n\tthird");

    const body = phone.calls[0]?.input.body;
    expect(body?.text).toBe("first\nsec ond \n\tthird");
    expect(feedbackInputSchema.safeParse(body).success).toBe(true);
    expect(phone.feedback().sent).not.toBeNull();
  });

  it("Given Send is pressed twice fast, then one call is made, and Send is busy until the answer", async () => {
    const phone = setUp();
    const release = phone.hold();
    phone.help.setText("Hello");

    const first = phone.help.send();
    const second = phone.help.send();
    const whileSending = phone.feedback();
    release();
    await Promise.all([first, second]);

    expect(whileSending.busy).toBe(true);
    expect(phone.calls).toHaveLength(1);
    expect(phone.feedback().busy).toBe(false);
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
    const phone = setUp({ answers: [answer] });

    await phone.write("Hello");

    expect(phone.feedback()).toMatchObject({ error: message, text: "Hello", sent: null });
  });

  it("Given no answer comes, when Send is pressed, then a line says we couldn't check that it was sent, the text stays, and nothing is sent later by itself", async () => {
    vi.useFakeTimers();
    const phone = setUp({ answers: [noAnswer] });

    await phone.write("Hello");
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    expect(phone.feedback().error).toBe("We couldn't check that it was sent. Try again.");
    expect(phone.feedback().text).toBe("Hello");
    expect(phone.calls).toHaveLength(1);
    vi.useRealTimers();
  });

  it("Given a lost answer, when the same text is sent again, then it has the same Idempotency-Key; given changed text or a new message, then a new key", async () => {
    const phone = setUp({ answers: [noAnswer, noAnswer] });

    await phone.write("Hello");
    await phone.help.send();
    await phone.write("Hello again");
    await phone.write("Hello again");

    const [first, retry, changed, next] = phone.calls.map((one) => one.input.idempotencyKey);
    expect(first).toEqual(expect.any(String));
    expect(retry).toBe(first);
    expect(changed).not.toBe(retry);
    // The one before was sent: the same words are a new message.
    expect(next).not.toBe(changed);
  });

  it.each([
    ["logs out", null],
    ["changes", "user-mike"],
  ])(
    "Given the person %s while it sends, then nothing of the answer shows to the next person",
    async (_, userId) => {
      for (const answer of [sent, fail(429, "rate_limited")]) {
        const phone = setUp({ answers: [answer] });
        const release = phone.hold();
        phone.help.setText("Hello");

        const sending = phone.help.send();
        phone.signIn(userId);
        release();
        await sending;

        expect(phone.calls).toHaveLength(1);
        expect(phone.help.view().feedback?.sent ?? null).toBeNull();
        expect(phone.help.view().feedback?.error ?? null).toBeNull();
      }
    },
  );
});

describe("Version, Terms and Privacy (B328)", () => {
  it('Given version 1.0.0 and build 42, then the phone shows "1.0.0 (42)" and sends `1.0.0+42`', async () => {
    const phone = setUp();

    await phone.write("Hello");

    expect(phone.help.view().version).toBe("1.0.0 (42)");
    expect(phone.calls[0]?.input.body.appVersion).toBe("1.0.0+42");
  });

  it('Given version 1.0.0 without a build, then the phone shows "1.0.0" and sends `1.0.0`', async () => {
    const phone = setUp({ build: null });

    await phone.write("Hello");

    expect(phone.help.view().version).toBe("1.0.0");
    expect(phone.calls[0]?.input.body.appVersion).toBe("1.0.0");
  });

  it.each(["", "x".repeat(400), "iPhone\u0000\n15"])(
    "Given a device text that is empty, over 120 characters or holds control characters (%#), then what is sent passes the contract",
    async (device) => {
      const phone = setUp({ device });

      await phone.write("Hello");

      expect(feedbackInputSchema.safeParse(phone.calls[0]?.input.body).success).toBe(true);
      expect(phone.feedback().sent).not.toBeNull();
    },
  );

  it("Given the legal pages are not live, then no Terms or Privacy row shows, only the version", () => {
    const phone = setUp();

    const view = phone.help.view();

    expect(view.legal).toEqual([]);
    expect(view.version).toBe("1.0.0 (42)");
  });

  it("Given they are live, then both rows open `/terms` and `/privacy` on the API's address", () => {
    legal.pages.areLive = true;
    const phone = setUp();

    const view = phone.help.view();

    expect(view.legal).toEqual([
      { label: expect.stringMatching(/^Terms/), url: "https://api.example.com/terms" },
      { label: expect.stringMatching(/^Privacy/), url: "https://api.example.com/privacy" },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-25-1947-help-and-email-limit. The real route, drawn.
describe("The Help page (B493)", () => {
  beforeEach(async () => {
    await start("2026-12-25T20:00:00.000Z");
    seen.businesses = { [BRIGHT_HOME]: [...TECH] };
  });
  afterEach(async () => {
    await leave();
    vi.useRealTimers();
  });

  it('Given the phone\'s Send feedback form is open, then "Your app version and phone model go with it." shows before anything is sent', async () => {
    const api = fakeRoutes({});
    const page = await open(HelpRoute);

    await page.press("Send feedback");

    expect(page.field("Send feedback")).toBeDefined();
    expect(page.words()).toContain("Your app version and phone model go with it.");
    expect(api.asked(sendFeedback.id)).toEqual([]);
  });

  it("Given the phone's Help, when Back is pressed, then it goes back once", async () => {
    const page = await open(HelpRoute);

    await page.press("Settings");

    expect(seen.router.back).toHaveBeenCalledOnce();
  });
});

describe("Permissions (B328)", () => {
  it("Given a tech without `job.close` on the phone, then Help opens, only split and offline are listed, and they can send feedback", async () => {
    const phone = setUp({ businesses: { [BRIGHT_HOME]: TECH } });

    await phone.write("Hello");

    expect(questionKeys(phone)).toEqual(["split", "offline"]);
    expect(phone.calls[0]?.input.params.businessId).toBe(BRIGHT_HOME);
    expect(phone.feedback().sent).not.toBeNull();
  });

  it("Given a person who is a tech in A and owner of B, then the owner questions show", () => {
    const phone = setUp({ businesses: { [BRIGHT_HOME]: TECH, [FAST_FIX]: OWNER } });

    expect(questionKeys(phone)).toEqual(["invite", "split", "settle", "estimate", "offline"]);
  });

  it("Given a person with no business on the phone, then Help opens without Send feedback", () => {
    const phone = setUp({ businesses: {} });

    const view = phone.help.view();

    expect(view.feedback).toBeNull();
    expect(view.questions.map((one) => one.key)).toEqual(["split", "offline"]);
    expect(view.version).toBe("1.0.0 (42)");
  });
});
