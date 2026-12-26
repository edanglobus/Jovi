// B654, B655: words, layout, cookie, headers and statuses of the page behind a job's link, through
// createApp().request(). The fake database answers dispatch.job_link_page, accept_job_link,
// decline_job_link, move_job_link and give_back_job_link in the shape of b654.md and b655.md
// ("Database"); the real ones are in supabase/tests/job_link_page.sql and job_link_details.sql, page
// and database together in job-link.page.db.test.ts.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md, b655.md)
import { createHash, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../../app";
import { createFakeLogoReader } from "../../../../integrations/storage";
import { createFakeDb } from "../../../../platform/db";
import { rejectAllTokens } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { makeLogoToken } from "../../../files";

type Answer = Record<string, unknown>;

const NAME = "Bright Home Services";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const LOGO = "0193b6a0-7c00-7000-8000-0000000000d1";
const SECRET = "test-email-link-secret-0123456789abcdef";
const TOKEN = randomBytes(32).toString("base64url");
const COOKIE = randomBytes(32).toString("base64url");
const COOKIE_NAME = `__Secure-jl_${createHash("sha256").update(TOKEN).digest("hex").slice(0, 16)}`;
const DIGITS = "0163";
const FORM = "application/x-www-form-urlencoded";
const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

const business = { name: NAME, phone: "+15125550100", timeZone: "America/Chicago" };
/** The job of page-1: 21:00 UTC is 3:00 PM in Chicago. */
const facts = {
  job_type: "Car key",
  city: "Austin",
  postal_code: "78702",
  starts_at: "2026-12-26T21:00:00+00:00" as string | null,
  time_zone: "America/Chicago",
  duration_minutes: 60,
  tech_percent: 50,
  name: "Ray Ortiz" as string | null,
};
const state = (name: string, more: Answer = {}): Answer => ({
  state: name,
  business_id: BUSINESS,
  business,
  logo_id: null,
  facts: null,
  job: null,
  was_taken: false,
  tries_left: null,
  ...more,
});
const waiting = (change: Partial<typeof facts> = {}, more: Answer = {}) =>
  state("waiting", { facts: { ...facts, ...change }, ...more });
/** The rest of the job, only in the browser that has it (page-3). */
const job = {
  status: "accepted",
  customer: { name: "Kevin Brooks" as string | null, phone: "+15125550177" },
  address: "88 Elm St, Austin 78702",
  notes: "Lost the only key.\nGate code 4410" as string | null,
  quoted_price_cents: 15_000 as number | null,
  tax_basis_points: null as number | null,
  fields: [
    { key: "car", label: "Car", value: "2019 Honda Civic" as string | number },
    { key: "keys", label: "How many keys", value: 1 },
  ],
  share_changed: false,
};
const taken = (change: Partial<typeof facts> = {}, more: Partial<typeof job> = {}) =>
  state("taken", { facts: { ...facts, ...change }, job: { ...job, ...more }, was_taken: true });
const nameless = (name: string) => state(name, { business_id: null, business: null });

beforeEach(() => {
  // 9:00 AM in Chicago, Saturday Dec 26.
  vi.useFakeTimers({ now: new Date("2026-12-26T15:00:00Z"), toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

/** `page` is what the link shows; the others what that press answers. */
function setup({
  page = waiting(),
  accept = taken(),
  decline = state("said_no"),
  move = taken({}, { status: "on_the_way" }),
  giveBack = state("given_back", { was_taken: true }),
  dbDown = false,
}: {
  page?: Answer;
  accept?: Answer;
  decline?: Answer;
  move?: Answer;
  giveBack?: Answer;
  dbDown?: boolean;
} = {}) {
  const db = createFakeDb((text) => {
    if (text.includes("accept_job_link")) return [{ answer: accept }];
    if (text.includes("decline_job_link")) return [{ answer: decline }];
    if (text.includes("move_job_link")) return [{ answer: move }];
    if (text.includes("give_back_job_link")) return [{ answer: giveBack }];
    if (text.includes("job_link_page")) return [{ answer: page }];
    return [];
  });
  const lines: string[] = [];
  const errorReporter = createFakeErrorReporter();
  const app = createApp({
    logger: createLogger("debug", {}, (line) => lines.push(line)),
    errorReporter,
    verifyToken: rejectAllTokens,
    ...(dbDown ? {} : { db }),
    emailLinks: { secret: SECRET, publicApiUrl: "https://api.example.com" },
    logoReader: createFakeLogoReader(),
  });
  const callsOf = (name: string) =>
    db.calls
      .filter((call) => call.text.includes(name))
      .map((call) => [call.userId, ...call.params]);
  return { app, db, lines, captured: errorReporter.captured, callsOf };
}
type App = ReturnType<typeof setup>["app"];

/** The page's words, tags stripped, so a test reads what a person sees. */
const shownText = (html: string) =>
  html
    .replace(/<(style|title|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&middot;", "·")
    .replaceAll("&nbsp;", " ")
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
const open = (app: App, { token = TOKEN, cookie = null as string | null } = {}) =>
  readPage(app.request(`/j/${token}`, { headers: withCookie(cookie) }));
/** The page with the reasons to give the job back. */
const openReasons = (app: App, { token = TOKEN, cookie = COOKIE as string | null } = {}) =>
  readPage(app.request(`/j/${token}/give-back`, { headers: withCookie(cookie) }));

interface Press {
  token?: string;
  cookie?: string | null;
  body?: string;
  type?: string;
  headers?: Record<string, string>;
}
const GOOD_BODY = {
  accept: `digits=${DIGITS}`,
  decline: "",
  status: "status=on_the_way",
  "give-back": "reason=late",
};
const press = (
  app: App,
  button: keyof typeof GOOD_BODY,
  { token = TOKEN, cookie = COOKIE, body, type = FORM, headers = {} }: Press = {},
) =>
  readPage(
    app.request(`/j/${token}/${button}`, {
      method: "POST",
      headers: { "content-type": type, ...withCookie(cookie), ...headers },
      body: body ?? GOOD_BODY[button],
    }),
  );

/** The cookie an answer sets: its value and its attributes, lower case. Null: none is set. */
function cookieOf(headers: Headers) {
  const set = headers.getSetCookie().find((line) => line.startsWith(`${COOKIE_NAME}=`));
  if (!set) return null;
  const [pair = "", ...rest] = set.split(";").map((part) => part.trim());
  return {
    value: pair.slice(COOKIE_NAME.length + 1),
    attributes: rest.map((r) => r.toLowerCase()),
  };
}
const deletesCookie = (headers: Headers) => cookieOf(headers)?.attributes.includes("max-age=0");
const tag = (html: string, pattern: RegExp) => pattern.exec(html)?.[0] ?? "";
const buttons = (html: string) =>
  shownText((html.match(/<button[\s\S]*?<\/button>/gi) ?? []).join("|"));
/** Every link: its words and its address, as a browser reads it. */
const linksOf = (html: string) =>
  [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)].map(
    ([, href = "", inside = ""]) => ({
      words: shownText(inside).trim(),
      href: href.replaceAll("&amp;", "&"),
    }),
  );
/** What the named inputs and buttons of a page would send. */
const sent = (html: string, name: string) =>
  (html.match(new RegExp(`<(input|button)\\b[^>]*name="${name}"[^>]*>`, "gi")) ?? []).map(
    (one) => /\bvalue="([^"]*)"/.exec(one)?.[1],
  );
const cssOf = (html: string) => tag(html, /<style>[\s\S]*?<\/style>/i);

describe("job link page: open", () => {
  it("Given a live link, when it opens, then it shows job type, area, time, length and share, and no customer, address, notes or price", async () => {
    const { app, callsOf } = setup();

    const { status, html, shown } = await open(app, { cookie: COOKIE });

    expect(status).toBe(200);
    // The database gets hashes, never the token or the cookie.
    expect(callsOf("job_link_page")).toEqual([["system", hash(TOKEN), hash(COOKIE)]]);
    for (const words of [
      "BH",
      NAME,
      "512-555-0100",
      "Call",
      "Hi Ray, can you take this job?",
      "Car key",
      "Today, 3:00 PM · about 1 hr",
      "Austin, 78702",
      "Full address after you accept",
      "You keep 50%",
      "Plus the parts you pay for",
      "Last 4 digits of your phone",
      "So nobody else can take your job.",
      "No app",
      "No sign-up",
      "Accept job",
      "Not this time",
    ]) {
      expect(shown).toContain(words);
    }
    expect(html).toContain(`<title>A job from ${NAME}</title>`);
    expect(html).toMatch(/<a\b[^>]*href="tel:\+15125550100"/);
    expect(shown).not.toMatch(/\$|null|undefined/);
  });

  it("Given the offer, when its form is read, then the digits have a label and a number keyboard, both forms post to their full path, and Accept points to its own", async () => {
    const { app } = setup();

    const { html } = await open(app);

    const input = tag(html, /<input\b[^>]*name="digits"[^>]*>/i);
    const id = /\bid="([^"]+)"/.exec(input)?.[1];
    for (const part of ['inputmode="numeric"', "pattern=", 'maxlength="4"', 'autocomplete="off"']) {
      expect(input).toContain(part);
    }
    expect(id).toBeTruthy();
    expect(html).toContain(`<label for="${id}"`);
    const forms = html.match(/<form\b[^>]*>/gi) ?? [];
    expect(forms.map((form) => /action="([^"]+)"/.exec(form)?.[1]).sort()).toEqual([
      `/j/${TOKEN}/accept`,
      `/j/${TOKEN}/decline`,
    ]);
    for (const form of forms) expect(form).toMatch(/method="post"/i);
    expect(forms.join()).toContain('id="accept"');
    expect(html).toMatch(/<button\b[^>]*form="accept"/i);
  });

  it.each([
    ["2026-12-26T21:00:00+00:00", 60, "Today, 3:00 PM · about 1 hr"],
    ["2026-12-27T15:30:00+00:00", 90, "Tomorrow, 9:30 AM · about 1 hr 30 min"],
    ["2026-12-28T21:00:00+00:00", 45, "Mon, Dec 28, 3:00 PM · about 45 min"],
    // Already Dec 27 in UTC, still today in Chicago.
    ["2026-12-27T03:00:00+00:00", 120, "Today, 9:00 PM · about 2 hr"],
    [null, 60, "Now · about 1 hr"],
  ])(
    "Given a job at %s of %i minutes, when the link opens, then the time reads %s, in the business's time zone",
    async (starts_at, duration_minutes, words) => {
      const { app } = setup({ page: waiting({ starts_at, duration_minutes }) });

      const { shown } = await open(app);

      expect(shown).toContain(words);
    },
  );

  it("Given an address typed by hand, when the link opens, then no area shows, only that the address comes after Accept", async () => {
    const { app } = setup({
      page: waiting({ city: null as never, postal_code: null as never }),
    });

    const { status, shown } = await open(app);

    expect(status).toBe(200);
    expect(shown).toMatch(/address after you accept/i);
    expect(shown).not.toMatch(/null|undefined|Austin|, ,/);
  });

  it("Given a person with no name left, or a business with no phone, when a page shows, then it greets with no name and has no Call button", async () => {
    const quiet = { ...business, phone: null };

    const offer = await open(setup({ page: waiting({ name: null }, { business: quiet }) }).app);
    const said = await open(setup({ page: state("said_no", { business: quiet }) }).app);

    expect(offer.shown).toContain("Hi, can you take this job?");
    expect(said.shown).toContain(`Changed your mind? Ask ${NAME}.`);
    for (const { html, shown } of [offer, said]) {
      expect(html).not.toContain("tel:");
      expect(shown).not.toMatch(/\bCall\b|null|undefined/);
    }
  });

  it("Given a name of one word, when the link opens, then it greets with it", async () => {
    const { shown } = await open(setup({ page: waiting({ name: "Ray" }) }).app);

    expect(shown).toContain("Hi Ray, can you take this job?");
  });

  it("Given a name, business or job type with HTML in it, when the page shows, then it is text", async () => {
    const { app } = setup({
      page: waiting(
        { name: "<i>Ray</i>", job_type: 'Car <script>x</script>"key"', city: "<u>Austin</u>" },
        { business: { ...business, name: "Locks <b>&</b> Keys" } },
      ),
    });

    const { status, html } = await open(app);

    expect(status).toBe(200);
    for (const raw of ["<i>Ray", "<script", "<u>Austin", "<b>&</b>"]) {
      expect(html).not.toContain(raw);
    }
    for (const kept of [
      "&lt;i&gt;Ray",
      "Car &lt;script&gt;",
      "&lt;b&gt;&amp;",
      "&lt;u&gt;Austin",
    ]) {
      expect(html).toContain(kept);
    }
  });

  // The real look is checked by eye at 320 and 390 px, on the pictures in the PR.
  it("Given a phone 320 px wide, when a page opens with long names, then nothing is cut and the main button is in reach", async () => {
    const long = "Bartholomew".repeat(12);
    const { app } = setup({
      page: waiting({ job_type: long, name: long }, { business: { ...business, name: long } }),
    });

    const { html, shown } = await open(app);

    expect(shown).toContain(`Hi ${long}, can you take this job?`);
    expect(html).toMatch(/<meta name="viewport" content="width=device-width, initial-scale=1"/);
    const css = tag(html, /<style>[\s\S]*?<\/style>/i);
    expect(css).toMatch(/overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/position:\s*sticky/);
    expect(css).toMatch(/bottom:\s*0/);
    expect(css).not.toMatch(/text-overflow|white-space:\s*nowrap|line-clamp/);
  });

  it("Given a business with a logo, when the page shows, then the logo takes the initials' place and images load only from its origin", async () => {
    const { app } = setup({ page: waiting({}, { logo_id: LOGO }) });

    const { html, shown, headers } = await open(app);

    const link = `https://api.example.com/logo/${makeLogoToken(SECRET, BUSINESS, LOGO)}`;
    expect(html).toContain(`src="${link}"`);
    expect(shown).not.toMatch(/\bBH\b/);
    const csp = headers.get("content-security-policy") ?? "";
    expect(/img-src ([^;]+)/.exec(csp)?.[1]).toContain("https://api.example.com");
    const bare = await open(setup().app);
    expect(bare.headers.get("content-security-policy")).not.toContain("img-src");
  });

  it("Given a link preview robot, when it reads the page with GET or HEAD, then only the read runs, and a GET of a button's address is 404", async () => {
    const { app, callsOf } = setup();

    const got = await open(app);
    const head = await readPage(app.request(`/j/${TOKEN}`, { method: "HEAD" }));
    const restored = await readPage(app.request(`/j/${TOKEN}/accept`));

    expect([got.status, head.status, restored.status]).toEqual([200, 200, 404]);
    expect(callsOf("job_link_page")).toHaveLength(2);
    expect([...callsOf("accept_job_link"), ...callsOf("decline_job_link")]).toEqual([]);
  });
});

/** Every state of the table "Pages" that is no form: status, and the words with a business named X. */
const over: [name: string, page: Answer, status: number, words: string[]][] = [
  [
    "someone_else",
    state("someone_else"),
    409,
    ["Someone else took this job", `Thanks for looking. ${NAME} can send you the next one.`],
  ],
  [
    "ran_out",
    state("ran_out"),
    410,
    ["This link has ended", `The job started or was canceled. Still free? Call ${NAME}.`],
  ],
  [
    "canceled before Accept",
    state("canceled"),
    410,
    ["This link has ended", `The job started or was canceled. Still free? Call ${NAME}.`],
  ],
  [
    "canceled after Accept",
    state("canceled", { was_taken: true }),
    410,
    ["This job was canceled", `Don't go to the customer. Questions? Call ${NAME}.`],
  ],
  [
    "stopped",
    state("stopped"),
    410,
    ["This link has ended", `${NAME} stopped it. Questions? Call them.`],
  ],
  [
    "replaced",
    state("replaced"),
    410,
    ["This link has ended", `There is a newer one. Open the last message from ${NAME}.`],
  ],
  [
    "wrong_digits",
    state("wrong_digits"),
    410,
    ["This link has ended", `Too many wrong numbers. Call ${NAME} for a new link.`],
  ],
  [
    "said_no",
    state("said_no"),
    410,
    ["You said no to this job", `Changed your mind? Call ${NAME}.`],
  ],
  [
    "taken_back",
    state("taken_back", { was_taken: true }),
    410,
    [
      "This job is not yours any more",
      `${NAME} took it back. Don't go to the customer. Questions? Call them.`,
    ],
  ],
  [
    "given_back",
    state("given_back", { was_taken: true }),
    410,
    ["You gave this job back", `Questions? Call ${NAME}.`],
  ],
  [
    "other_browser",
    state("other_browser", { was_taken: true }),
    403,
    [
      "This job is open somewhere else",
      `To keep the customer's details private, it opens only in the phone and browser that accepted it. Need it here? Ask ${NAME} for a new link.`,
    ],
  ],
  ["done", state("done", { was_taken: true }), 200, ["This job is closed"]],
];

describe("job link page: every other state", () => {
  it.each(over)(
    "Given a link that is %s, when it opens, then it answers its page, with the business and no job, form or button",
    async (_name, page, status, words) => {
      const { app } = setup({ page });

      const answer = await open(app, { cookie: COOKIE });

      expect(answer.status).toBe(status);
      for (const line of [NAME, ...words]) expect(answer.shown).toContain(line);
      expect(answer.html).toContain(`<title>A job from ${NAME}</title>`);
      expect(answer.html).not.toMatch(/<(form|button|input)\b/i);
      expect(answer.shown).not.toMatch(/Car key|Austin|78702|50%|Ray/);
    },
  );

  it("Given a new link on a taken job, when it opens, then it shows nothing of the job until the right 4 digits tie the new browser", async () => {
    const { app } = setup({ page: state("new_browser", { was_taken: true }) });

    const { status, html, shown } = await open(app);

    expect(status).toBe(200);
    for (const words of [NAME, "Open your job", "Last 4 digits of your phone"]) {
      expect(shown).toContain(words);
    }
    expect(buttons(html)).toContain("Open job");
    expect(buttons(html)).not.toMatch(/Accept|Not this time/);
    expect(html).toContain(`action="/j/${TOKEN}/accept"`);
    expect(html).not.toContain("/decline");
    expect(shown).not.toMatch(/Ray|Car key|Austin|50%/);
  });

  it("Given a closed business or a deleted job, when its link opens, then the link has ended, with no name", async () => {
    const { app } = setup({ page: nameless("ended") });

    const { status, html, shown } = await open(app);

    expect(status).toBe(410);
    expect(shown).toContain("This link has ended");
    expect(html).not.toMatch(/A job from|null|undefined|tel:/);
  });

  it("Given an open offer, a wrong number, an open job or a job taken back, when the page shows, then there is no invitation; and none on any other page before B668", async () => {
    const pages = [
      waiting(),
      waiting({}, { tries_left: 4 }),
      taken(),
      ...over.map(([, page]) => page),
    ];

    const answers = [];
    for (const page of pages) answers.push(await open(setup({ page }).app, { cookie: COOKIE }));

    for (const { html, shown, status } of answers) {
      expect(status).not.toBe(404);
      expect(html).toContain(NAME);
      expect(shown).not.toMatch(
        /Run your own business|See how Servlex works|Get your jobs in one app/,
      );
      expect(html).not.toContain("/send-jobs");
    }
  });

  it("Given an unknown token, one of another shape, or a sealed token of an emailed link, when it opens, then 404, the same page, no business name and no cookie", async () => {
    const { app, db } = setup({ page: nameless("not_found") });
    const unknown = await open(app);
    const callsForUnknown = db.calls.length;

    const shapes = [
      TOKEN.slice(1),
      `${TOKEN}A`,
      `${TOKEN.slice(1)}.`,
      makeLogoToken(SECRET, BUSINESS, LOGO),
    ];
    const bad = [];
    for (const token of shapes)
      bad.push(await open(app, { token }), await press(app, "accept", { token }));

    expect(callsForUnknown).toBe(1);
    // Another shape never reaches the database.
    expect(db.calls).toHaveLength(callsForUnknown);
    for (const page of [unknown, ...bad]) {
      expect(page.status).toBe(404);
      expect(page.shown).toContain("This link does not work");
      expect(page.shown).toContain("Open the link from the last message.");
      expect(page.html).toBe(unknown.html);
      expect(page.headers.getSetCookie()).toEqual([]);
    }
    expect(unknown.html).not.toMatch(/Bright|null|undefined/);
  });
});

describe("job link page: the cookie", () => {
  it("Given the page sets its cookie, when it is read, then it is `HttpOnly`, `Secure`, `SameSite=Lax`, on `/j`, with no domain, and new for each browser", async () => {
    const { app } = setup();

    const [first, second] = [await open(app), await open(app)];

    const cookie = cookieOf(first.headers);
    expect(cookie?.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(cookie?.attributes.sort()).toEqual(
      ["httponly", `max-age=${180 * 24 * 60 * 60}`, "path=/j", "samesite=lax", "secure"].sort(),
    );
    expect(cookieOf(second.headers)?.value).not.toBe(cookie?.value);
    expect(first.html).not.toContain(cookie?.value as string);
  });

  it("Given a browser with a cookie of this link, when the page opens again, then the cookie keeps its value; an unknown or ended link sets none", async () => {
    const kept = [];
    for (const page of [waiting(), state("new_browser", { was_taken: true }), taken()]) {
      kept.push(cookieOf((await open(setup({ page }).app, { cookie: COOKIE })).headers)?.value);
    }
    const misshapen = await open(setup().app, { cookie: "short" });
    const without = [];
    for (const page of [
      nameless("not_found"),
      nameless("ended"),
      ...over.map(([, page]) => page),
    ]) {
      without.push((await open(setup({ page }).app)).headers.getSetCookie());
    }
    const ended = await open(setup({ page: state("stopped") }).app, { cookie: COOKIE });

    expect(kept).toEqual([COOKIE, COOKIE, COOKIE]);
    expect(cookieOf(misshapen.headers)?.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // Nothing new, whether it says nothing or deletes.
    expect(without.flat().filter((line) => !/max-age=0/i.test(line))).toEqual([]);
    expect(deletesCookie(ended.headers)).toBe(true);
  });
});

describe("job link page: Accept", () => {
  it("Given the right 4 digits, when Accept is pressed, then it answers 303 to the link's own address, with the hashes and digits to the database once", async () => {
    const { app, callsOf } = setup();

    const { status, headers } = await press(app, "accept");

    expect(status).toBe(303);
    expect(headers.get("location")).toBe(`/j/${TOKEN}`);
    expect(callsOf("accept_job_link")).toEqual([["system", hash(TOKEN), hash(COOKIE), DIGITS]]);
    expect(headers.get("cache-control")).toBe("no-store");
    expect(headers.get("referrer-policy")).toBe("no-referrer");
    expect(headers.get("x-robots-tag")).toBe("noindex");
  });

  it.each([
    [4, "Not the number this was sent to. 4 tries left."],
    [1, "Not the number this was sent to. 1 try left."],
  ])(
    "Given wrong digits, when Accept is pressed, then the page says how many tries are left (%i), keeps what was typed, and ties the error to the field",
    async (tries_left, words) => {
      const { app } = setup({ accept: waiting({}, { tries_left }) });

      const { status, html, shown } = await press(app, "accept", { body: "digits=0136" });

      expect(status).toBe(422);
      expect(shown).toContain(words);
      expect(shown).toContain(`New phone number? Call ${NAME}.`);
      expect(shown).toContain("Car key");
      const input = tag(html, /<input\b[^>]*name="digits"[^>]*>/i);
      expect(input).toContain('value="0136"');
      const error = /aria-describedby="([^"]+)"/.exec(input)?.[1]?.split(" ") ?? [];
      expect(error.some((id) => new RegExp(`id="${id}"[^>]*>[^<]*Not the number`).test(html))).toBe(
        true,
      );
    },
  );

  it("Given wrong digits on a new link of a taken job, when Open job is pressed, then 422 with the tries left and nothing of the job", async () => {
    const { app } = setup({ accept: state("new_browser", { was_taken: true, tries_left: 3 }) });

    const { status, shown } = await press(app, "accept", { body: "digits=0136" });

    expect(status).toBe(422);
    expect(shown).toContain("Open your job");
    expect(shown).toContain("3 tries left.");
    expect(shown).not.toMatch(/Ray|Car key|Austin|50%/);
  });

  it("Given digits that are not 4 numbers, none, or two values, when Accept is pressed, then 400, nothing changes and no try is counted", async () => {
    const { app, callsOf } = setup();

    const answers = [];
    for (const body of [
      "digits=016",
      "digits=01634",
      "digits=01a3",
      "digits=",
      "",
      "digits=0163&digits=0164",
    ]) {
      answers.push(await press(app, "accept", { body }));
    }
    answers.push(
      await press(app, "accept", { body: '{"digits":"0163"}', type: "application/json" }),
    );
    const markup = await press(app, "accept", { body: 'digits="><b>' });

    for (const { status, shown } of [...answers, markup]) {
      expect(status).toBe(400);
      expect(shown).not.toContain("tries left");
    }
    // What was typed comes back only when it is 4 numbers.
    expect(markup.html).not.toMatch(/value="[^"]/);
    expect(callsOf("accept_job_link")).toEqual([]);
  });

  it("Given a browser that keeps no cookie, when Accept is pressed, then nothing changes and it says to open the link in Safari or Chrome", async () => {
    const { app, callsOf } = setup();

    const answers = [
      await press(app, "accept", { cookie: null }),
      await press(app, "accept", { cookie: "short" }),
    ];

    for (const { status, shown, headers } of answers) {
      expect(status).toBe(403);
      expect(shown).toContain("Open this link in Safari or Chrome");
      // Set here, the second press would work by itself and hide the problem.
      expect(cookieOf(headers)?.value || null).toBeNull();
    }
    expect(callsOf("accept_job_link")).toEqual([]);
  });

  it("Given a link that is over, when Accept is pressed with no cookie or with bad digits, then the page of that state shows", async () => {
    const { app, callsOf } = setup({ page: state("ran_out") });

    const answers = [
      await press(app, "accept", { cookie: null }),
      await press(app, "accept", { body: "digits=1" }),
    ];

    for (const { status, shown } of answers) {
      expect(status).toBe(410);
      expect(shown).toContain("This link has ended");
    }
    expect(callsOf("accept_job_link")).toEqual([]);
  });

  it.each(["cross-site", "same-site"])(
    "Given a press that another website sent (%s), when it arrives, then 403 and nothing changes, for Accept and for Not this time",
    async (site) => {
      const { app, db } = setup();
      const headers = { "sec-fetch-site": site };

      const answers = [
        await press(app, "accept", { headers }),
        await press(app, "decline", { headers }),
      ];

      expect(answers.map((answer) => answer.status)).toEqual([403, 403]);
      expect(db.calls).toEqual([]);
    },
  );

  it("Given our own form with `Origin: null`, as `no-referrer` makes browsers send, or an older browser with no such headers, when Accept is pressed, then it works", async () => {
    const { app } = setup();

    const ours = await press(app, "accept", {
      headers: { "sec-fetch-site": "same-origin", origin: "null" },
    });
    const older = await press(app, "accept");

    expect([ours.status, older.status]).toEqual([303, 303]);
  });

  it.each(over.filter(([name]) => name !== "done"))(
    "Given a link that is %s by the time Accept arrives, when it is pressed, then the page of that state shows in place",
    async (_name, page, status, words) => {
      const { app } = setup({ accept: page });

      const answer = await press(app, "accept");

      expect(answer.status).toBe(status);
      expect(answer.shown).toContain(words[0]);
    },
  );
});

describe("job link page: Not this time", () => {
  it("Given an open offer, when Not this time is pressed, also with no cookie, then 200 with You said no", async () => {
    const { app, callsOf } = setup();

    const answers = [await press(app, "decline"), await press(app, "decline", { cookie: null })];

    for (const { status, shown } of answers) {
      expect(status).toBe(200);
      expect(shown).toContain("You said no to this job");
      expect(shown).toContain(`Changed your mind? Call ${NAME}.`);
    }
    expect(callsOf("decline_job_link")).toEqual([
      ["system", hash(TOKEN)],
      ["system", hash(TOKEN)],
    ]);
  });
});

/** What stays inside the browser that has the job. The business is in Austin too, so no city. */
const PRIVATE = /Kevin|Brooks|5550177|88 Elm|Gate code|only key|Honda|How many keys|\$150/;

describe("job link page: the job (B655)", () => {
  it("Given an accepted job, when its browser opens the link, then it shows the customer's name and phone, address, note, fields, price told and share", async () => {
    const { app } = setup({ page: taken() });

    const { status, html, shown } = await open(app, { cookie: COOKIE });

    expect(status).toBe(200);
    for (const words of [
      NAME,
      "It's yours, Ray",
      "Car key · Kevin Brooks · Today, 3:00 PM",
      "88 Elm St, Austin 78702",
      "2019 Honda Civic Car",
      "1 How many keys",
      "Lost the only key. Gate code 4410 Note",
      "$150.00 told on the phone",
      "You keep 50%, plus parts",
      "Come back from the same link, on this phone.",
    ]) {
      expect(shown).toContain(words);
    }
    expect(linksOf(html).map(({ href }) => href)).toContain("tel:+15125550177");
    expect(shown).not.toMatch(/for the address|null|undefined/);
  });

  it("Given no note, no fields, no price or no tax rate, when the page shows, then those rows are missing; a price of $0.00 shows", async () => {
    const empty = { notes: null, fields: [], quoted_price_cents: null };

    const bare = await open(setup({ page: taken({}, empty) }).app, { cookie: COOKIE });
    const free = await open(setup({ page: taken({}, { quoted_price_cents: 0 }) }).app, {
      cookie: COOKIE,
    });

    expect(bare.shown).toContain("88 Elm St, Austin 78702");
    expect(bare.shown).toContain("You keep 50% Plus the parts you pay for");
    expect(bare.shown).not.toMatch(/\bNote\b|told on the phone|\$|\btax\b|null|undefined/i);
    expect(free.shown).toContain("$0.00 told on the phone");
    expect(free.shown).not.toMatch(/\btax\b/i);
  });

  it("Given a customer with no name, when the page shows, then the line has only the job type and the time, and Call still works", async () => {
    const customer = { name: null, phone: "+15125550177" };
    const { app } = setup({ page: taken({}, { customer }) });

    const { status, html, shown } = await open(app, { cookie: COOKIE });

    expect(status).toBe(200);
    expect(shown).toContain("Car key · Today, 3:00 PM");
    expect(shown).not.toMatch(/· ·|null|undefined/);
    expect(linksOf(html).map(({ href }) => href)).toContain("tel:+15125550177");
  });

  it("Given a tax rate, when the page shows, then it says the tax comes on top of the price", async () => {
    const { app } = setup({ page: taken({}, { tax_basis_points: 825 }) });

    const { shown } = await open(app, { cookie: COOKIE });

    expect(shown).toContain("$150.00 told on the phone");
    expect(shown).toContain("8.25%");
    expect(shown).toMatch(/\btax\b/i);
    expect(shown).toMatch(/on top/i);
  });

  it("Given Directions, Call and Text, when they are read, then they open maps with the address, the phone and Messages, and hold no token", async () => {
    const { app } = setup({ page: taken({}, { address: "88 Elm St #4 & Main, Austin" }) });

    const { html } = await open(app, { cookie: COOKIE });

    const links = linksOf(html).filter(({ words }) => /^(Directions|Call|Text)$/.test(words));
    // The first Call is the business, in the header.
    expect(links.map(({ words }) => words)).toEqual(["Call", "Directions", "Call", "Text"]);
    const [office, directions, call, message] = links.map(({ href }) => href);
    expect(office).toBe("tel:+15125550100");
    expect(directions).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=88%20Elm%20St%20%234%20%26%20Main%2C%20Austin",
    );
    expect(call).toBe("tel:+15125550177");
    expect(message).toMatch(/^sms:\+15125550177(\?&body=)?$/);
    for (const { href } of links) expect(href).not.toContain(TOKEN);
  });

  it("Given a customer, address, note or field with HTML in it, when the page shows, then it is text, and the note keeps its lines", async () => {
    const { app } = setup({
      page: taken(
        {},
        {
          customer: { name: "<i>Kevin</i>", phone: "+15125550177" },
          address: '88 <u>Elm</u> "St"',
          notes: "First <b>line</b>\nSecond line",
          fields: [{ key: "car", label: "Car <s>now</s>", value: "<script>x</script>" }],
        },
      ),
    });

    const { status, html } = await open(app, { cookie: COOKIE });

    expect(status).toBe(200);
    for (const raw of ["<i>Kevin", "<u>Elm", "<b>line", "<s>now", "<script"]) {
      expect(html).not.toContain(raw);
    }
    for (const kept of [
      "&lt;i&gt;Kevin",
      "88 &lt;u&gt;Elm&lt;/u&gt; &quot;St&quot;",
      "Car &lt;s&gt;now",
      "&lt;script&gt;x",
    ]) {
      expect(html).toContain(kept);
    }
    const lines = /First &lt;b&gt;line&lt;\/b&gt;(\n|<br\s*\/?>\n?)Second line/.exec(html)?.[1];
    expect(lines).toBeDefined();
    if (lines === "\n") expect(cssOf(html)).toMatch(/white-space:\s*pre-(line|wrap)/);
  });

  it('Given the owner changes the share after Accept, when the page loads, then it shows the new share and "Changed by {business}"; the same share, or no change, shows no such words', async () => {
    const changed = await open(
      setup({ page: taken({ tech_percent: 60 }, { share_changed: true }) }).app,
      { cookie: COOKIE },
    );
    const noPrice = await open(
      setup({
        page: taken({ tech_percent: 60 }, { share_changed: true, quoted_price_cents: null }),
      }).app,
      { cookie: COOKIE },
    );
    const same = await open(setup({ page: taken() }).app, { cookie: COOKIE });

    for (const { shown } of [changed, noPrice]) {
      expect(shown).toContain("You keep 60%");
      expect(shown).toContain(`Changed by ${NAME}`);
    }
    expect(same.shown).toContain("You keep 50%, plus parts");
    expect(same.shown).not.toContain("Changed by");
  });

  // The real look is checked by eye at 320 and 390 px, on the pictures in the PR.
  it("Given a phone 320 px wide, when the details or the reasons open with long names, then nothing is cut and the main button is in reach", async () => {
    const long = "Bartholomew".repeat(12);
    const { app } = setup({
      page: {
        ...taken(
          { job_type: long, name: long },
          {
            customer: { name: `${long}c`, phone: "+15125550177" },
            address: `${long}a`,
            notes: `${long}n`,
            fields: [{ key: "car", label: `${long}l`, value: `${long}v` }],
          },
        ),
        business: { ...business, name: `${long}b` },
      },
    });

    const details = await open(app, { cookie: COOKIE });
    const reasons = await openReasons(app);

    for (const end of ["c", "a", "n", "l", "v", "b"]) {
      expect(details.shown).toContain(`${long}${end}`);
    }
    expect(reasons.shown).toContain(`${long}b finds someone else.`);
    for (const [page, button] of [
      [details, "I'm on my way"],
      [reasons, "Give it back"],
    ] as const) {
      const css = cssOf(page.html);
      expect(css).toMatch(/overflow-wrap:\s*anywhere/);
      expect(css).not.toMatch(/text-overflow|white-space:\s*nowrap|line-clamp/);
      expect(css).toMatch(/\.bar\{[^}]*position:\s*sticky[^}]*bottom:\s*0/);
      const bar = page.html.slice(page.html.indexOf('class="bar"'));
      expect(buttons(bar)).toContain(button);
    }
  });

  it("Given a taken job with no job in the answer, when the page opens, then it says the link has ended, never half a job", async () => {
    const { app } = setup({ page: { ...taken(), job: null } });

    const { status, html, shown } = await open(app, { cookie: COOKIE });

    expect(status).toBe(410);
    expect(shown).toContain("This link has ended");
    expect(html).not.toMatch(/<(form|button|input)\b/i);
  });
});

describe("job link page: I'm on my way, I've arrived (B655)", () => {
  const steps = ["Accepted", "On the way", "Arrived", "Closed"];

  it.each([
    ["accepted", "It's yours, Ray", "Accepted", "I'm on my way", "on_the_way"],
    ["on_the_way", "On your way, Ray", "On the way", "I've arrived", "arrived"],
    ["arrived", "You've arrived, Ray", "Arrived", null, null],
  ])(
    "Given each status, when the page opens, then it shows one main button: I'm on my way, then I've arrived, then none until B656 (%s)",
    async (status, title, step, button, value) => {
      const { app } = setup({ page: taken({}, { status }) });

      const { html, shown } = await open(app, { cookie: COOKIE });

      expect(shown).toContain(title);
      const stepList = (html.match(/<(ol|ul)\b[\s\S]*?<\/\1>/gi) ?? []).find((one) =>
        one.includes("aria-current"),
      );
      const list = (stepList?.match(/<li\b[\s\S]*?<\/li>/gi) ?? []).map((one) => ({
        words: shownText(one).trim(),
        isNow: /aria-current="step"/.test(one),
      }));
      expect(list).toEqual(steps.map((words) => ({ words, isNow: words === step })));
      expect(html.match(/<button\b/gi) ?? []).toHaveLength(button ? 1 : 0);
      expect(sent(html, "status")).toEqual(value ? [value] : []);
      const giveBack = linksOf(html).filter(({ words }) => words === "I can't do this job");
      expect(giveBack.map(({ href }) => href)).toEqual(button ? [`/j/${TOKEN}/give-back`] : []);
      if (button) {
        expect(buttons(html).trim()).toBe(button);
        const form = tag(html, /<form\b[^>]*>/i);
        expect(form).toMatch(/method="post"/i);
        expect(form).toContain(`action="/j/${TOKEN}/status"`);
        expect(shown).not.toContain("Finished?");
      } else {
        expect(html).not.toMatch(/<form\b/i);
        expect(shown).toContain(`Finished? Call ${NAME} to close the job.`);
      }
    },
  );

  it.each(["on_the_way", "arrived"])(
    "Given an accepted job, when I'm on my way and then I've arrived are pressed, then it answers 303 to the link's own address, with the hashes and the status to the database once (%s)",
    async (status) => {
      const { app, callsOf } = setup();

      const answer = await press(app, "status", { body: `status=${status}` });

      expect([answer.status, answer.headers.get("location")]).toEqual([303, `/j/${TOKEN}`]);
      expect(callsOf("move_job_link")).toEqual([["system", hash(TOKEN), hash(COOKIE), status]]);
    },
  );

  it("Given an old tab, when On my way is pressed on an arrived job, or Arrived before On my way, then 303 too, and the page shows the job as it is", async () => {
    const answers = [];
    for (const [status, body] of [
      ["arrived", "status=on_the_way"],
      ["accepted", "status=arrived"],
    ] as const) {
      const { app } = setup({ move: taken({}, { status }) });
      answers.push(await press(app, "status", { body }));
    }

    expect(answers.map(({ status }) => status)).toEqual([303, 303]);
  });

  it("Given a status that is not one of the two, none, or two values, when it is posted, then 400 and nothing changes", async () => {
    const { app, callsOf } = setup({ page: taken() });

    const answers = [];
    for (const body of [
      "status=done",
      "status=accepted",
      "status=",
      "",
      "status=on_the_way&status=arrived",
    ]) {
      answers.push(await press(app, "status", { body }));
    }
    answers.push(
      await press(app, "status", { body: '{"status":"arrived"}', type: "application/json" }),
    );

    for (const { status, headers } of answers) {
      expect(status).toBe(400);
      expect(headers.get("content-type")).toMatch(/^text\/html/);
    }
    expect(callsOf("move_job_link")).toEqual([]);
  });
});

describe("job link page: give back (B655)", () => {
  const reasons = {
    late: "I'm running late",
    not_my_work: "It's not my kind of work",
    no_part: "I don't have the part or tool",
    other: "Something else",
  };

  it("Given the reasons are opened, when the page is asked for, also by a robot, then nothing changes and no reason is picked", async () => {
    const { app, callsOf, db } = setup({ page: taken() });

    const { status, html, shown } = await openReasons(app);
    const head = await readPage(
      app.request(`/j/${TOKEN}/give-back`, { method: "HEAD", headers: withCookie(COOKIE) }),
    );
    const restored = await readPage(app.request(`/j/${TOKEN}/status`));

    expect([status, head.status, restored.status]).toEqual([200, 200, 404]);
    for (const words of [
      "Give the job back?",
      `${NAME} finds someone else. You can't open this job again.`,
      ...Object.values(reasons),
    ]) {
      expect(shown).toContain(words);
    }
    const radios = html.match(/<input\b[^>]*type="radio"[^>]*>/gi) ?? [];
    expect(sent(html, "reason")).toEqual(Object.keys(reasons));
    expect(radios).toHaveLength(4);
    expect(radios.join()).toMatch(/\srequired\b/);
    expect(radios.join()).not.toMatch(/\schecked\b/);
    expect(buttons(html).trim()).toBe("Give it back");
    expect(tag(html, /<form\b[^>]*>/i)).toContain(`action="/j/${TOKEN}/give-back"`);
    const back = linksOf(html).filter(({ href }) => href === `/j/${TOKEN}`);
    expect(back.map(({ words }) => words.replace(/^‹\s*/, ""))).toEqual(["Job", "Keep the job"]);
    // The same read as the job page, once per call, and nothing else.
    expect(callsOf("job_link_page")).toEqual(Array(2).fill(["system", hash(TOKEN), hash(COOKIE)]));
    expect(db.calls).toHaveLength(2);
  });

  it.each(Object.entries(reasons))(
    "Given a reason, when the job is given back, then 200 with You gave this job back, and the database gets the words, not the key (%s)",
    async (key, words) => {
      const { app, callsOf } = setup({ page: taken() });

      const { status, shown, headers } = await press(app, "give-back", { body: `reason=${key}` });

      expect(status).toBe(200);
      expect(shown).toContain("You gave this job back");
      expect(shown).toContain(`Questions? Call ${NAME}.`);
      expect(deletesCookie(headers)).toBe(true);
      const calls = callsOf("give_back_job_link");
      expect(calls).toHaveLength(1);
      expect(calls[0]?.slice(0, 3)).toEqual(["system", hash(TOKEN), hash(COOKIE)]);
      // The picture's apostrophe or a plain one.
      expect(String(calls[0]?.[3]).replaceAll("’", "'")).toBe(words);
    },
  );

  it('Given no reason, an unknown one, or two, when Give it back is pressed, then 400, the reasons again with "Pick a reason.", and nothing changes', async () => {
    const { app, callsOf } = setup({ page: taken() });

    const answers = [];
    for (const body of ["", "reason=", "reason=bored", "reason=late&reason=other"]) {
      answers.push(await press(app, "give-back", { body }));
    }

    for (const { status, html, shown } of answers) {
      expect(status).toBe(400);
      expect(shown).toContain("Pick a reason.");
      expect(sent(html, "reason")).toEqual(Object.keys(reasons));
      expect(shown).not.toContain("bored");
    }
    expect(callsOf("give_back_job_link")).toEqual([]);
  });

  it("Given the tech has arrived, when the reasons are opened or Give it back is pressed, then 409, the page says to call, and nothing changes", async () => {
    const there = taken({}, { status: "arrived" });
    const { app, callsOf } = setup({ page: there, giveBack: there });

    const answers = [
      await openReasons(app),
      await press(app, "give-back", { body: "reason=bored" }),
    ];
    const callsBefore = callsOf("give_back_job_link");
    answers.push(await press(app, "give-back"));

    expect(callsBefore).toEqual([]);
    for (const { status, html, shown } of answers) {
      expect(status).toBe(409);
      expect(shown).toContain("It's too late to give it back here");
      expect(shown).toContain(`You've arrived. Can't finish? Call ${NAME}.`);
      expect(html).not.toMatch(/<(form|input|button)\b/i);
      const back = linksOf(html).filter(({ href }) => href === `/j/${TOKEN}`);
      expect(back.map(({ words }) => words.replace(/^‹\s*/, ""))).toEqual(["Job"]);
    }
  });
});

describe("job link page: only this browser (B655)", () => {
  // Rule of b654.md ("Edge cases"), for the two new lines.
  it("Given a business with no phone, when the job is arrived or it is too late to give it back, then the lines say Ask, not Call", async () => {
    const page = {
      ...taken({}, { status: "arrived" }),
      business: { ...business, phone: null },
    };
    const { app } = setup({ page });

    const details = await open(app, { cookie: COOKIE });
    const tooLate = await openReasons(app);

    expect(details.shown).toContain(`Finished? Ask ${NAME} to close the job.`);
    expect(tooLate.shown).toContain(`Can't finish? Ask ${NAME}.`);
  });

  it.each(over)(
    "Given a link that is %s, when a status or give back is pressed, well or badly filled, or the reasons are opened, then the page of that state shows in place and no customer detail",
    async (name, page, status, words) => {
      const { app } = setup({ page, move: page, giveBack: page });

      const pressed = await press(app, "give-back");
      const answers = [
        await press(app, "status"),
        await press(app, "status", { body: "status=done" }),
        await press(app, "give-back", { body: "" }),
        await openReasons(app),
      ];

      // They just said it, also when the first answer got lost.
      expect(pressed.status).toBe(name === "given_back" ? 200 : status);
      expect(answers.map((answer) => answer.status)).toEqual(Array(4).fill(status));
      for (const { html, shown } of [pressed, ...answers]) {
        expect(shown).toContain(words[0]);
        expect(html).not.toMatch(/<(form|button|input)\b/i);
        expect(html).not.toMatch(PRIVATE);
      }
    },
  );

  it("Given another browser, no cookie, or an unknown token, when a status or give back is pressed, then 403 or 404, nothing changes and no customer detail shows", async () => {
    const other = state("other_browser", { was_taken: true });
    const missing = nameless("not_found");
    const stranger = setup({ page: other, move: other, giveBack: other });
    const unknown = setup({ page: missing, move: missing, giveBack: missing });
    const misshapen = setup();

    const seen = [];
    for (const button of ["status", "give-back"] as const) {
      seen.push([
        await press(stranger.app, button),
        await press(stranger.app, button, { cookie: null }),
        await press(unknown.app, button),
        await press(misshapen.app, button, { token: TOKEN.slice(1) }),
      ]);
    }
    seen.push([
      await openReasons(stranger.app),
      await openReasons(stranger.app, { cookie: null }),
      await openReasons(unknown.app),
      await openReasons(misshapen.app, { token: TOKEN.slice(1) }),
    ]);

    for (const answers of seen) {
      expect(answers.map(({ status }) => status)).toEqual([403, 403, 404, 404]);
      expect(answers[0]?.shown).toContain("This job is open somewhere else");
      expect(answers[3]?.shown).toContain("This link does not work");
      // The page of the state, not the router's own 404.
      for (const { headers } of answers) expect(headers.get("cache-control")).toBe("no-store");
    }
    expect(misshapen.db.calls).toEqual([]);
  });

  it.each([
    ["waiting", waiting(), "Accept job"],
    ["new_browser", state("new_browser", { was_taken: true }), "Open job"],
  ])(
    "Given a link that waits for digits, when a status or give back is posted, then nothing changes and the digits show (%s)",
    async (_name, page, button) => {
      const { app } = setup({ page, move: page, giveBack: page });

      const answers = [
        await press(app, "status"),
        await press(app, "give-back"),
        await press(app, "status", { body: "" }),
        await press(app, "give-back", { body: "" }),
        await openReasons(app),
      ];

      for (const { status, html, shown } of answers) {
        expect(status).toBe(200);
        expect(shown).toContain("Last 4 digits of your phone");
        expect(buttons(html)).toContain(button);
        expect(shown).not.toMatch(/Give the job back|Pick a reason/);
      }
    },
  );

  it.each(["cross-site", "same-site"])(
    "Given a press that another website sent (%s), when it arrives, then 403 and nothing changes, for both",
    async (site) => {
      const { app, db } = setup({ page: taken() });
      const headers = { "sec-fetch-site": site };

      const answers = [
        await press(app, "status", { headers }),
        await press(app, "give-back", { headers }),
      ];

      for (const { status, shown } of answers) {
        expect(status).toBe(403);
        expect(shown).toContain("This press came from another website. Nothing changed.");
      }
      expect(db.calls).toEqual([]);
    },
  );

  it("Given any of the new pages, when it answers, then it is never cached, indexed or framed, sends no referrer, and no log has the token, cookie, reason or customer", async () => {
    const there = taken({}, { status: "arrived" });
    const worlds = [
      setup({ page: taken() }),
      setup({ page: there, giveBack: there }),
      setup({ page: state("replaced"), move: state("replaced"), giveBack: state("replaced") }),
      setup({ dbDown: true }),
    ];

    const pages = [];
    for (const { app } of worlds) {
      pages.push(await open(app, { cookie: COOKIE }), await openReasons(app));
      pages.push(
        await press(app, "status"),
        await press(app, "give-back", { body: "reason=not_my_work" }),
      );
      pages.push(
        await press(app, "status", { body: "status=x" }),
        await press(app, "give-back", { body: "reason=x" }),
      );
    }
    const { app } = worlds[0] as (typeof worlds)[number];
    const tooBig = [
      await press(app, "status", { body: `status=${"x".repeat(2000)}` }),
      await press(app, "give-back", { body: `reason=${"x".repeat(2000)}` }),
    ];

    expect(tooBig.map(({ status }) => status)).toEqual([413, 413]);
    for (const { headers, html, status } of [...pages, ...tooBig]) {
      expect(headers.get("cache-control"), `${status}`).toBe("no-store");
      expect(headers.get("referrer-policy")).toBe("no-referrer");
      expect(headers.get("x-robots-tag")).toBe("noindex");
      if (status === 303) continue;
      const csp = headers.get("content-security-policy") ?? "";
      for (const rule of ["default-src 'none'", "frame-ancestors 'none'", "form-action 'self'"]) {
        expect(csp).toContain(rule);
      }
      expect(csp).not.toMatch(/script-src/);
      expect(html).not.toMatch(/<script\b/i);
    }
    const written = worlds.flatMap(({ lines }) => lines).join("\n");
    expect(written).toContain("/j/:token/status");
    expect(written).toContain("/j/:token/give-back");
    for (const secret of [
      TOKEN,
      hash(TOKEN),
      COOKIE,
      hash(COOKIE),
      "not_my_work",
      "my kind of work",
      "Ray",
    ]) {
      expect(written, secret).not.toContain(secret);
    }
    expect(written).not.toMatch(PRIVATE);
  });

  it("Given the database is down, when a press arrives, then 503 with a page that says to open the link again to see if it was saved", async () => {
    const { app, lines, captured } = setup({ dbDown: true });

    const pressed = [await press(app, "status"), await press(app, "give-back")];
    const opened = await openReasons(app);

    for (const { status, headers, shown } of [...pressed, opened]) {
      expect(status).toBe(503);
      expect(headers.get("content-type")).toMatch(/^text\/html/);
      expect(shown).toContain("Try again in a minute");
    }
    for (const { shown } of pressed) {
      expect(shown).toMatch(/Open the link again to see if .* was saved\./);
      expect(shown).not.toMatch(/nothing (was |has )?changed/i);
    }
    expect(opened.shown).toContain("Nothing changed.");
    expect(captured).toHaveLength(3);
    expect(lines.join() + JSON.stringify(captured)).not.toContain(TOKEN);
  });
});

describe("job link page: any page", () => {
  // B742. Spec: agent-os/specs/2026-12-26-1810-unreadable-answers
  it.each([
    ["the link", (app: App) => open(app)],
    ["the reasons", (app: App) => openReasons(app)],
    ["accept", (app: App) => press(app, "accept")],
    ["decline", (app: App) => press(app, "decline")],
    ["status", (app: App) => press(app, "status")],
    ["give-back", (app: App) => press(app, "give-back")],
  ])(
    "Given the job link page (%s), when the database answers something its repo can't read, then it answers 500 and it is reported once",
    async (_handler, send) => {
      const odd = state("a state from later");
      const { app, captured } = setup({
        page: odd,
        accept: odd,
        decline: odd,
        move: odd,
        giveBack: odd,
      });

      const { status, html } = await send(app);

      expect(status).toBe(500);
      expect(JSON.parse(html).error.code).toBe("internal_error");
      expect(captured).toHaveLength(1);
    },
  );

  it("Given any page, when it answers, then it is never cached, indexed or framed, sends no referrer, and no log has the token, digits or cookie", async () => {
    const worlds = [
      setup(),
      setup({ page: taken(), accept: waiting({}, { tries_left: 2 }) }),
      ...over.map(([, page]) => setup({ page, accept: page, decline: page })),
      setup({ page: nameless("not_found"), accept: nameless("not_found") }),
      setup({ dbDown: true }),
    ];

    const pages = [];
    for (const { app } of worlds) {
      pages.push(await open(app, { cookie: COOKIE }), await press(app, "accept"));
      pages.push(await press(app, "decline"), await press(app, "accept", { cookie: null }));
    }
    const { app } = worlds[0] as (typeof worlds)[number];
    pages.push(await press(app, "accept", { body: "digits=1" }));
    const tooBig = await press(app, "accept", { body: `digits=${"1".repeat(2000)}` });
    pages.push(tooBig);

    expect(tooBig.status).toBe(413);
    for (const { headers, html, status } of pages) {
      expect(headers.get("cache-control"), `${status}`).toBe("no-store");
      expect(headers.get("referrer-policy")).toBe("no-referrer");
      expect(headers.get("x-robots-tag")).toBe("noindex");
      if (status === 303) continue;
      const csp = headers.get("content-security-policy") ?? "";
      expect(headers.get("content-type")).toBe("text/html; charset=utf-8");
      for (const rule of ["default-src 'none'", "frame-ancestors 'none'", "form-action 'self'"]) {
        expect(csp).toContain(rule);
      }
      expect(csp).not.toMatch(/script-src/);
      expect(html).not.toMatch(/<script\b/i);
    }
    const written = worlds.flatMap(({ lines }) => lines).join("\n");
    expect(written).toContain("/j/:token/accept");
    const given = pages.map(({ headers }) => cookieOf(headers)?.value).filter(Boolean) as string[];
    for (const secret of [
      TOKEN,
      hash(TOKEN),
      COOKIE,
      hash(COOKIE),
      ...given,
      NAME,
      "Ray",
      "Austin",
    ]) {
      expect(written, secret).not.toContain(secret);
    }
    // The digits as a value: a time or a random id can hold these 4 numbers by chance.
    expect(written).not.toMatch(new RegExp(`digits=|"${DIGITS}"`));
  });

  it("Given the database is down, when a page is asked for, then 503 with a page; after a press it says to open the link again to see if it was saved", async () => {
    const { app, lines, captured } = setup({ dbDown: true });

    const opened = await open(app);
    const pressed = [await press(app, "accept"), await press(app, "decline")];

    for (const { status, headers, shown } of [opened, ...pressed]) {
      expect(status).toBe(503);
      expect(headers.get("content-type")).toMatch(/^text\/html/);
      expect(shown).toContain("Try again in a minute");
    }
    expect(opened.shown).toContain("Nothing changed.");
    for (const { shown } of pressed) {
      expect(shown).toMatch(/Open the link again to see if .* was saved\./);
      expect(shown).not.toMatch(/nothing (was |has )?changed/i);
    }
    expect(captured).toHaveLength(3);
    expect(lines.join() + JSON.stringify(captured)).not.toContain(TOKEN);
  });
});
