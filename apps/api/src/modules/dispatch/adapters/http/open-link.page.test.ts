// B663 part a: words, form, cookie, headers and statuses of the page of a link for anyone, through
// createApp().request(). The fake database answers dispatch.job_link_page, ask_for_job and withdraw_ask
// in the shape of b663.md ("Database"); the real ones are in supabase/tests/open_links.sql, page and
// database together in open-link.page.db.test.ts. States a personal link has too: job-link.page.test.ts.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b663.md
import { createHash, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import { rejectAllTokens } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { pressButton } from "../../../../platform/testing";

type Answer = Record<string, unknown>;

const NAME = "Bright Home Services";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const TOKEN = randomBytes(32).toString("base64url");
const COOKIE = randomBytes(32).toString("base64url");
const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");
const COOKIE_NAME = `__Secure-jl_${hash(TOKEN).slice(0, 16)}`;
const WANT = "I want this job";
const QUIT = "I don’t want it any more";
const GOOD = { name: "Sam Ortiz", phone: "512-555-0134" };

const business = { name: NAME, phone: "+15125550100", timeZone: "America/Chicago" };
/** The job of page-12: 21:00 UTC is 3:00 PM in Chicago. */
const facts = {
  job_type: "Car key",
  city: "Austin",
  postal_code: "78702",
  starts_at: "2026-12-26T21:00:00+00:00",
  time_zone: "America/Chicago",
  duration_minutes: 60,
  tech_percent: 50,
  name: null as string | null,
};
const state = (name: string, more: Answer = {}): Answer => ({
  state: name,
  business_id: BUSINESS,
  business,
  logo_id: null,
  facts: null,
  job: null,
  money: null,
  in_business: null,
  was_taken: false,
  tries_left: null,
  ...more,
});
const openPage = () => state("open", { facts });
const asked = (name = "Sam Ortiz") => state("asked", { facts: { ...facts, name } });

beforeEach(() => {
  // 9:00 AM in Chicago, Saturday Dec 26.
  vi.useFakeTimers({ now: new Date("2026-12-26T15:00:00Z"), toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

/** `page` is what the link shows; the others what that press answers. */
function setup({ page = openPage(), ask = asked(), withdraw = state("withdrawn") } = {}) {
  const db = createFakeDb((text) => {
    if (text.includes("ask_for_job")) return [{ answer: ask }];
    if (text.includes("withdraw_ask")) return [{ answer: withdraw }];
    if (text.includes("job_link_page")) return [{ answer: page }];
    return [];
  });
  const lines: string[] = [];
  const app = createApp({
    logger: createLogger("debug", {}, (line) => lines.push(line)),
    errorReporter: createFakeErrorReporter(),
    verifyToken: rejectAllTokens,
    db,
  });
  const callsOf = (name: string) =>
    db.calls
      .filter((call) => call.text.includes(name))
      .map((call) => [call.userId, ...call.params]);
  return { app, db, lines, callsOf };
}
type App = ReturnType<typeof setup>["app"];

/** The page's words, tags stripped, so a test reads what a person sees. */
const shownText = (html: string) =>
  html
    .replace(/<(style|title|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&middot;", "·")
    .replace(/&#39;|&rsquo;|’/g, "'")
    .replace(/\s+/g, " ")
    .replace(/ ([.,?!])/g, "$1");
async function readPage(pending: Response | Promise<Response>) {
  const response = await pending;
  const html = await response.text();
  return { status: response.status, headers: response.headers, html, shown: shownText(html) };
}
const withCookie = (cookie: string | null): Record<string, string> =>
  cookie ? { cookie: `${COOKIE_NAME}=${cookie}` } : {};
const open = (app: App, cookie: string | null = COOKIE) =>
  readPage(app.request(`/j/${TOKEN}`, { headers: withCookie(cookie) }));
const press = (
  app: App,
  button: "ask" | "withdraw",
  {
    form = button === "ask" ? GOOD : {},
    cookie = COOKIE as string | null,
    headers = {} as Record<string, string>,
  }: {
    form?: Record<string, string>;
    cookie?: string | null;
    headers?: Record<string, string>;
  } = {},
) =>
  readPage(
    app.request(`/j/${TOKEN}/${button}`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        ...withCookie(cookie),
        ...headers,
      },
      body: new URLSearchParams(form).toString(),
    }),
  );
const inputOf = (html: string, name: string) =>
  new RegExp(`<input\\b[^>]*name="${name}"[^>]*>`, "i").exec(html)?.[0] ?? "";
/** The words of the elements this field is described by, that are an error. */
const errorAt = (html: string, name: string) => {
  const ids = /aria-describedby="([^"]+)"/.exec(inputOf(html, name))?.[1]?.split(" ") ?? [];
  return ids.some((id) =>
    new RegExp(`<p(?=[^>]*id="${id}")(?=[^>]*role="alert")[^>]*>[^<]+`).test(html),
  );
};

describe("open link page: the form", () => {
  it("Given an open link, when it opens, then it asks for a name and phone, has no Accept, and shows no customer, address, notes or price", async () => {
    const { app, callsOf } = setup();

    const { status, html, shown } = await open(app);

    expect(status).toBe(200);
    expect(callsOf("job_link_page")).toEqual([["system", hash(TOKEN), hash(COOKIE)]]);
    for (const words of [
      NAME,
      "512-555-0100",
      "Open job, who can take it?",
      "Car key",
      "Today, 3:00 PM · about 1 hr",
      "Austin, 78702",
      "Full address if you get the job",
      "You keep 50%",
      "Your name",
      "Mobile phone",
      "If you get it, the job comes to this number.",
      WANT,
    ]) {
      expect(shown).toContain(words);
    }
    expect(html).toContain(`<title>A job from ${NAME}</title>`);
    for (const name of ["name", "phone"]) {
      const id = /\bid="([^"]+)"/.exec(inputOf(html, name))?.[1];
      expect(id, name).toBeTruthy();
      expect(html).toContain(`<label for="${id}"`);
    }
    expect(inputOf(html, "phone")).toMatch(/type="tel"|inputmode="tel"/);
    expect(pressButton(html, WANT, GOOD).path).toBe(`/j/${TOKEN}/ask`);
    expect(shown).not.toMatch(/Accept|Not this time|\$|null|undefined/);
  });

  it("Given I want this job, when it is pressed, then 303 to the link, with the hashes, the name and the number to the database once", async () => {
    const { app, callsOf } = setup();

    const { status, headers } = await press(app, "ask");

    expect(status).toBe(303);
    expect(headers.get("location")).toBe(`/j/${TOKEN}`);
    expect(callsOf("ask_for_job")).toEqual([
      ["system", hash(TOKEN), hash(COOKIE), "Sam Ortiz", "+15125550134"],
    ]);
  });

  it.each([
    ["no name", { name: " " }, "name"],
    ["over 60 characters", { name: "a".repeat(61) }, "name"],
    ["a web address in it", { name: "<b>www.keys" }, "name"],
    ["a bad phone", { phone: "555-0134" }, "phone"],
  ])(
    "Given no name, over 60 characters, a web address in it, or a bad phone, when it is sent, then 400, the form with what was typed, the error at its field, and nothing is saved (%s)",
    async (_name, change, field) => {
      const { app, callsOf } = setup();
      const typed: Record<string, string> = { ...GOOD, ...change };

      const { status, html, headers } = await press(app, "ask", { form: typed });

      expect(status).toBe(400);
      expect(headers.get("refresh")).toBeNull();
      for (const name of ["name", "phone"]) {
        expect(errorAt(html, name), name).toBe(name === field);
        expect(/aria-invalid="true"/.test(inputOf(html, name)), name).toBe(name === field);
      }
      const kept = pressButton(html, WANT).body;
      expect(kept.get("phone")).toBe(typed.phone);
      expect(kept.get("name")?.trim()).toBe(typed.name?.trim());
      expect(html).not.toContain("<b>www");
      expect(callsOf("ask_for_job")).toEqual([]);
    },
  );

  it("Given a browser that keeps no cookie, when it asks, then nothing is saved and it says to open the link in Safari or Chrome", async () => {
    const { app, callsOf } = setup();

    const { status, shown, headers } = await press(app, "ask", { cookie: null });

    expect(status).toBe(403);
    expect(shown).toContain("Open this link in Safari or Chrome");
    // Set here, the second press would work by itself and hide the problem.
    expect(headers.getSetCookie()).toEqual([]);
    expect(callsOf("ask_for_job")).toEqual([]);
  });

  it.each(["cross-site", "same-site"])(
    "Given a press another website sent, when it arrives, then 403 and nothing changes, for both (%s)",
    async (site) => {
      const { app, db } = setup();
      const headers = { "sec-fetch-site": site };

      const answers = [
        await press(app, "ask", { headers }),
        await press(app, "withdraw", { headers }),
      ];

      expect(answers.map((answer) => answer.status)).toEqual([403, 403]);
      expect(db.calls).toEqual([]);
    },
  );
});

describe("open link page: who asked", () => {
  it("Given who asked, when the page is open, then it loads itself again; the form never does", async () => {
    const listed = await open(setup({ page: asked() }).app);
    const form = await open(setup().app);
    const others = [];
    for (const name of ["withdrawn", "full", "someone_else", "ran_out", "stopped", "canceled"]) {
      others.push((await open(setup({ page: state(name) }).app)).headers.get("refresh"));
    }

    expect(listed.status).toBe(200);
    expect(listed.headers.get("refresh")).toBe("60");
    for (const words of [
      "You're on the list, Sam",
      `${NAME} picks who gets it`,
      "Job Car key",
      "When Today, 3:00 PM",
      "Where Austin, 78702",
      "You keep 50%",
      "This page updates by itself.",
    ]) {
      expect(listed.shown).toContain(words);
    }
    expect(listed.html).not.toMatch(/<input\b/i);
    expect(pressButton(listed.html, QUIT).path).toBe(`/j/${TOKEN}/withdraw`);
    expect([form.status, form.headers.get("refresh")]).toEqual([200, null]);
    expect(others).toEqual(Array(6).fill(null));
  });

  it("Given I don't want it any more, when it is pressed, then 303 to the link; the same press again shows that they are off the list", async () => {
    const first = setup({ page: asked() });
    const page = state("withdrawn");

    const pressed = await press(first.app, "withdraw");
    const after = await open(setup({ page }).app);

    expect([pressed.status, pressed.headers.get("location")]).toEqual([303, `/j/${TOKEN}`]);
    expect(first.callsOf("withdraw_ask")).toEqual([["system", hash(TOKEN), hash(COOKIE)]]);
    expect(after.status).toBe(200);
    expect(after.shown).toContain("You're off the list");
    expect(after.shown).toContain(`Changed your mind? Call ${NAME}.`);
    expect(after.html).not.toMatch(/<(form|button|input)\b/i);
  });

  it("Given 20 asks, when one more is sent or the link opens, then 409 and no form", async () => {
    const full = state("full");
    const { app } = setup({ page: full, ask: full });

    const answers = [await open(app), await press(app, "ask")];

    for (const { status, html, shown } of answers) {
      expect(status).toBe(409);
      expect(shown).toContain("Enough people asked for this job");
      expect(shown).toContain(`Still free? Call ${NAME}.`);
      expect(html).not.toMatch(/<(form|button|input)\b/i);
    }
  });

  it("Given a typed name with HTML, when the page or the list shows it, then it is plain text", async () => {
    const { html, shown } = await open(setup({ page: asked("<i>Sam</i>") }).app);

    expect(shown).toContain("You're on the list");
    expect(html).toContain("&lt;i&gt;Sam");
    expect(html).not.toContain("<i>Sam");
  });

  it("Given the form, when it opens, then its cookie is set; on the list and off it, the cookie stays", async () => {
    const first = await open(setup().app, null);
    const kept = [];
    for (const page of [asked(), state("withdrawn")]) {
      const { status, headers } = await open(setup({ page }).app);
      kept.push([status, headers.getSetCookie().filter((line) => /max-age=0/i.test(line))]);
    }

    expect(first.headers.getSetCookie()).toHaveLength(1);
    expect(first.headers.getSetCookie()[0]).toMatch(
      new RegExp(`^${COOKIE_NAME}=[A-Za-z0-9_-]{43};.*HttpOnly`),
    );
    expect(kept).toEqual([
      [200, []],
      [200, []],
    ]);
  });
});

describe("open link page: any page", () => {
  it("Given any of these pages, when it answers, then it has the headers of the personal page, and no log has the token, cookie, name or phone", async () => {
    const full = state("full");
    const worlds = [
      setup(),
      setup({ page: asked("Quincy Adler") }),
      setup({ page: state("withdrawn") }),
      setup({ page: full, ask: full, withdraw: full }),
    ];
    const form = { name: "Quincy Adler", phone: "512-555-0199" };

    const pages = [];
    for (const { app } of worlds) {
      pages.push(await open(app), await press(app, "ask", { form }));
      pages.push(await press(app, "withdraw"), await press(app, "ask", { form, cookie: null }));
      pages.push(await press(app, "ask", { form: { ...form, phone: "1" } }));
    }
    const { app } = worlds[0] as (typeof worlds)[number];
    const tooBig = await press(app, "ask", { form: { ...form, name: "a".repeat(3000) } });

    expect(tooBig.status).toBe(413);
    for (const { headers, html, status } of [...pages, tooBig]) {
      expect([200, 303, 400, 403, 409, 413]).toContain(status);
      expect(headers.get("cache-control"), `${status}`).toBe("no-store");
      expect(headers.get("referrer-policy")).toBe("no-referrer");
      expect(headers.get("x-robots-tag")).toBe("noindex");
      if (status === 303) continue;
      const csp = headers.get("content-security-policy") ?? "";
      expect(headers.get("content-type")).toBe("text/html; charset=utf-8");
      for (const rule of ["default-src 'none'", "frame-ancestors 'none'", "form-action 'self'"]) {
        expect(csp).toContain(rule);
      }
      expect(html).not.toMatch(/<script\b/i);
    }
    const written = worlds.flatMap(({ lines }) => lines).join("\n");
    expect(written).toContain("/j/:token/ask");
    for (const secret of [TOKEN, hash(TOKEN), COOKIE, hash(COOKIE), "Quincy", "Adler", "5550199"]) {
      expect(written, secret).not.toContain(secret);
    }
  });
});
