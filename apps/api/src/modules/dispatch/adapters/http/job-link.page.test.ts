// B654 to B656: words, layout, cookie, headers and statuses of the page behind a job's link, through
// createApp().request(). The fake database answers dispatch.job_link_page, accept_job_link,
// decline_job_link, move_job_link, give_back_job_link, close_view_job_link and close_job_link in the
// shape of b654.md, b655.md and b656.md ("Database"); the real ones are in supabase/tests
// (job_link_page.sql, job_link_details.sql, job_link_close.sql), page and database together in
// job-link.page.db.test.ts.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md, b655.md, b656.md)
import { createHash, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../../app";
import { createFakeLogoReader } from "../../../../integrations/storage";
import { createFakeDb } from "../../../../platform/db";
import { rejectAllTokens } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { type Pressed, pressButton } from "../../../../platform/testing";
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
  usual_minutes: 60 as number | undefined,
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
  money: null,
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
  start_tax_basis_points: null as number | null,
  fields: [
    { key: "car", label: "Car", value: "2019 Honda Civic" as string | number },
    { key: "keys", label: "How many keys", value: 1 },
  ],
  share_changed: false,
};
const taken = (change: Partial<typeof facts> = {}, more: Partial<typeof job> = {}) =>
  state("taken", { facts: { ...facts, ...change }, job: { ...job, ...more }, was_taken: true });
/** They are at the door: the job can be closed (B656). */
const arrived = (more: Partial<typeof job> = {}) => taken({}, { status: "arrived", ...more });
/** The money of a closed job, as page-6 has it: 22:05 UTC is 4:05 PM in Chicago. */
const money = {
  closed_at: "2026-12-28T22:05:00.123456+00:00",
  amount_cents: 15_000,
  tax_basis_points: null as number | null,
  tax_cents: 0,
  payment_method: "cash",
  paid_to: "tech",
  tech_parts_cents: 1_200,
  tech_percent: 50,
  tech_share_cents: 8_100,
  balance_change_cents: -6_900,
  name: "Ray Ortiz" as string | null,
  time_zone: "America/Chicago",
};
const closed = (change: Partial<typeof money> = {}, more: Answer = {}) =>
  state("done", { money: { ...money, ...change }, was_taken: true, ...more });
const nameless = (name: string) => state(name, { business_id: null, business: null });

beforeEach(() => {
  // 9:00 AM in Chicago, Saturday Dec 26.
  vi.useFakeTimers({ now: new Date("2026-12-26T15:00:00Z"), toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

/** What the close reads beside the job: the owner can change it while the tech looks at the check. */
interface Share {
  percent: number;
  techSharesTax: boolean;
}
/** The rows close_view_job_link and close_job_link stand on: `page` until a close is saved. */
function closeRows(page: Answer, share: Share) {
  const saved: Answer[] = [];
  const view = () => {
    const [first] = saved;
    if (!first) return page;
    return closed({
      amount_cents: first.amount_cents as number,
      tax_basis_points: first.tax_basis_points as number | null,
      tax_cents: (first.tax_cents as number | null) ?? 0,
      payment_method: first.payment_method as string,
      paid_to: first.paid_to as string,
      tech_parts_cents: (first.parts as { cost_cents: number }[]).reduce(
        (sum, part) => sum + part.cost_cents,
        0,
      ),
      tech_percent: first.tech_percent as number,
      tech_share_cents: first.tech_share_cents as number,
      balance_change_cents: first.balance_change_cents as number,
    });
  };
  const close = () => {
    const now = view();
    if (now.state !== "taken") return null;
    if ((now.job as typeof job | null)?.status !== "arrived") return { outcome: "illegal" };
    return {
      outcome: "ready",
      tech_id: "0193b6a0-7c00-7000-8000-0000000000a1",
      job_percent: share.percent,
      job_type_percent: null,
      tech_percent: null,
      business_percent: null,
      tech_owns: false,
      tech_shares_tax: share.techSharesTax,
    };
  };
  const save = (sent: unknown) => {
    saved.push(JSON.parse(String(sent)) as Answer);
    return view();
  };
  return { saved, view, readForClose: () => ({ ...view(), close: close() }), save };
}

/** `page` is what the link shows; the others what that press answers. */
function setup({
  page = waiting(),
  accept = taken(),
  decline = state("said_no"),
  move = taken({}, { status: "on_the_way" }),
  giveBack = state("given_back", { was_taken: true }),
  share = { percent: 50, techSharesTax: false },
  dbDown = false,
}: {
  page?: Answer;
  accept?: Answer;
  decline?: Answer;
  move?: Answer;
  giveBack?: Answer;
  share?: Share;
  dbDown?: boolean;
} = {}) {
  const rows = closeRows(page, share);
  const db = createFakeDb((text, params) => {
    if (text.includes("close_view_job_link")) return [{ answer: rows.readForClose() }];
    if (text.includes("close_job_link")) return [{ answer: rows.save(params?.[2]) }];
    if (text.includes("accept_job_link")) return [{ answer: accept }];
    if (text.includes("decline_job_link")) return [{ answer: decline }];
    if (text.includes("move_job_link")) return [{ answer: move }];
    if (text.includes("give_back_job_link")) return [{ answer: giveBack }];
    if (text.includes("job_link_page")) return [{ answer: rows.view() }];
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
  return { app, db, lines, captured: errorReporter.captured, callsOf, saved: rows.saved, share };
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
      "Today, 3:00 PM",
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
      const { app } = setup({ page: waiting({ starts_at, duration_minutes, usual_minutes: 30 }) });

      const { shown } = await open(app);

      expect(shown).toContain(words);
    },
  );

  it.each([60, undefined])(
    "Given a job of 60 minutes and a usual length of %s, when the link opens, then no length is said (B1024)",
    async (usual_minutes) => {
      const { app } = setup({ page: waiting({ duration_minutes: 60, usual_minutes }) });

      const { shown } = await open(app);

      expect(shown).not.toContain("about");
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
  [
    "in_business",
    state("in_business", { in_business: "North Key", was_taken: true }),
    200,
    ["This job is in North Key now", "Open it in the app."],
  ],
  [
    "in_business, of a business with no name to show",
    state("in_business", { in_business: null, was_taken: true }),
    200,
    ["This job is in your business now", "Open it in the app."],
  ],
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
    "Given each status, when the page opens, then it shows one main button: I'm on my way, then I've arrived, then Close the job (%s)",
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
      } else {
        expect(html).not.toMatch(/<form\b/i);
      }
      expect(shown).not.toContain("Finished?");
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
  // Rule of b654.md ("Edge cases").
  it("Given a business with no phone, when it is too late to give the job back, then the line says Ask, not Call", async () => {
    const page = {
      ...taken({}, { status: "arrived" }),
      business: { ...business, phone: null },
    };
    const { app } = setup({ page });

    const tooLate = await openReasons(app);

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

/** The customer, whatever was typed in the form. */
const CUSTOMER = /Kevin|Brooks|5550177|88 Elm|Gate code|only key|Honda|How many keys/;
const SEE = "See what you keep";
/** $150.00 in cash that the tech has, as in page-4. */
const PAID = { amount: "150.00", method: "cash", paid_to: "tech" };

const openForm = (app: App, { token = TOKEN, cookie = COOKIE as string | null } = {}) =>
  readPage(app.request(`/j/${token}/close`, { headers: withCookie(cookie) }));
type Page = Awaited<ReturnType<typeof readPage>>;
const send = (
  app: App,
  { path, body }: Pressed,
  { cookie = COOKIE, headers = {} }: Pick<Press, "cookie" | "headers"> = {},
) =>
  readPage(
    app.request(path, {
      method: "POST",
      headers: { "content-type": FORM, ...withCookie(cookie), ...headers },
      body: body.toString(),
    }),
  );
/** Presses a button of a page that is open, as a browser would. */
const pressOn = (app: App, page: Page, button: string, typed: Record<string, string> = {}) =>
  send(app, pressButton(page.html, button, typed));
/** Opens the form, fills it and presses See what you keep. */
const check = async (app: App, typed: Record<string, string> = PAID) =>
  pressOn(app, await openForm(app), SEE, typed);

const CLOSE_PATHS = { check: `/j/${TOKEN}/close/check`, close: `/j/${TOKEN}/close` };
const SEEN = { seen_percent: "50", seen_total: "15000", seen_keep: "7500", seen_move: "-7500" };
/** A press with no page before it: `body` as it is on the wire. */
const post = (app: App, path: string, body: string, more: Parameters<typeof send>[2] = {}) =>
  send(app, { path, body: new URLSearchParams(body) }, more);
const wire = (fields: Record<string, string>) => new URLSearchParams(fields).toString();
/** Filled well: each press gets past the form. */
const GOOD_CLOSE = wire({ ...PAID, parts: "", ...SEEN });

const inputOf = (html: string, name: string) =>
  tag(html, new RegExp(`<input\\b[^>]*\\bname="${name}"[^>]*>`, "i"));
/** What the radios of a name have picked. */
const picked = (html: string, name: string) =>
  (html.match(new RegExp(`<input\\b[^>]*\\bname="${name}"[^>]*>`, "gi")) ?? [])
    .filter((one) => /\schecked\b/i.test(one))
    .map((one) => /\bvalue="([^"]*)"/.exec(one)?.[1]);
/** The field an error is tied to: the first one in, or at, the element it describes. */
function fieldOfError(html: string, words: string) {
  // An input has no words of its own: the error comes right after it.
  const id = [...html.matchAll(/<(?!input\b)\w+\b[^>]*\bid="([^"]+)"[^>]*>/gi)].find(
    ({ 0: open, index }) =>
      shownText(html.slice(index + open.length))
        .trim()
        .startsWith(words),
  )?.[1];
  const tied = [...html.matchAll(/<\w+\b[^>]*\baria-describedby="([^"]*)"[^>]*>/gi)].find(
    ([, ids = ""]) => id !== undefined && ids.split(" ").includes(id),
  );
  return tied ? /\bname="([^"]+)"/.exec(html.slice(tied.index))?.[1] : undefined;
}
const focused = (html: string) =>
  (html.match(/<[^>]*\sautofocus\b[^>]*>/gi) ?? []).map((one) => /\bname="([^"]+)"/.exec(one)?.[1]);
const barOf = (html: string) => html.slice(html.indexOf('class="bar"'));

const ERRORS = {
  amount: "Type what the customer paid, like 150.00.",
  price: "Type the price before tax, like 150.00.",
  method: "Pick how they paid.",
  paid_to: "Pick who has the money.",
  parts: "Type the cost, like 12.00.",
  tax: "Use 0 to 100, like 8.25.",
};

describe("job link page: the close form (B656)", () => {
  it('Given an arrived job, when the page opens, then its one main button is "Close the job", which opens the form; before that there is no such button', async () => {
    const there = await open(setup({ page: arrived() }).app, { cookie: COOKIE });
    const before = [];
    for (const status of ["accepted", "on_the_way"]) {
      before.push(await open(setup({ page: taken({}, { status }) }).app, { cookie: COOKIE }));
    }

    expect(linksOf(barOf(there.html))).toEqual([
      { words: "Close the job", href: `/j/${TOKEN}/close` },
    ]);
    expect(there.html).not.toMatch(/<button\b/i);
    for (const { html, shown } of before) {
      expect(shown).not.toContain("Close the job");
      expect(html).not.toContain(`/j/${TOKEN}/close`);
    }
  });

  it("Given the form opens, when it is read, then no amount, method or payer is picked, and a robot that reads it changes nothing", async () => {
    const { app, db, callsOf } = setup({ page: arrived() });

    const { status, html, shown } = await openForm(app);
    const head = await readPage(
      app.request(`/j/${TOKEN}/close`, { method: "HEAD", headers: withCookie(COOKIE) }),
    );

    expect([status, head.status]).toEqual([200, 200]);
    expect(inputOf(html, "amount")).not.toMatch(/\bvalue="[^"]/);
    expect(inputOf(html, "parts")).not.toMatch(/\bvalue="[^"]/);
    expect([picked(html, "method"), picked(html, "paid_to")]).toEqual([[], []]);
    expect(sent(html, "method")).toEqual(["cash", "card", "zelle", "check", "venmo"]);
    expect(sent(html, "paid_to")).toEqual(["tech", "business"]);
    // The price told on the phone would be sent by mistake.
    expect(shown).not.toContain("$150");
    expect(html).not.toMatch(CUSTOMER);
    expect(db.calls).toHaveLength(2);
    expect(callsOf("job_link_page")).toEqual(Array(2).fill(["system", hash(TOKEN), hash(COOKIE)]));
  });

  it("Given a tab with the check that the browser opens again, when it asks for that address, then 303 to the form; a token of another shape gets its page", async () => {
    const { app, db } = setup({ page: arrived() });

    const restored = await readPage(app.request(CLOSE_PATHS.check));
    const misshapen = await readPage(app.request(`/j/${TOKEN.slice(1)}/close/check`));

    expect([restored.status, restored.headers.get("location")]).toEqual([303, CLOSE_PATHS.close]);
    expect(misshapen.status).toBe(404);
    expect(misshapen.shown).toContain("This link does not work");
    expect(db.calls).toEqual([]);
  });

  it("Given Back from the check, when the browser shows the form, then it may fill in again what was typed", async () => {
    const { app } = setup({ page: arrived({ start_tax_basis_points: 825 }) });

    const { html } = await openForm(app);

    // With autocomplete="off" a browser empties the field on Back.
    for (const name of ["amount", "tax", "parts"]) {
      expect(inputOf(html, name)).not.toContain("autocomplete");
    }
  });

  it("Given a job with no rate, when a tax is sent by hand, then the check and the form have none", async () => {
    const { app } = setup({ page: arrived() });
    const body = wire({ ...PAID, parts: "", tax: "9", start_tax: "825" });

    const checked = await post(app, CLOSE_PATHS.check, body);
    const back = await pressOn(app, checked, "Change");

    expect(checked.shown).toContain("Customer paid $150.00 in cash");
    expect(checked.shown).not.toMatch(/\bTax\b/);
    expect(back.shown).toContain("Customer paid");
    expect(back.shown).not.toMatch(/\btax\b/i);
  });

  it("Given a job with no rate and a business with none, when the form opens, then it asks what `page-4` asks", async () => {
    for (const start_tax_basis_points of [null, 0]) {
      const { app } = setup({ page: arrived({ start_tax_basis_points }) });

      const { html, shown } = await openForm(app);

      for (const words of [
        NAME,
        "Close the job",
        "Customer paid",
        "How",
        "Cash",
        "Card",
        "Zelle",
        "Check",
        "Venmo",
        "Who has the money?",
        "I have it",
        `${NAME} has it`,
        "Parts you paid for",
        "You get this back first. Leave it empty if you bought nothing.",
      ]) {
        expect(shown).toContain(words);
      }
      expect(shown).not.toMatch(/\btax\b|\bOther\b|null|undefined/i);
      expect(html).not.toMatch(/<input\b(?=[^>]*name="tax")(?![^>]*type="hidden")/i);
      expect(buttons(barOf(html)).trim()).toBe(SEE);
      expect(pressButton(html, SEE).path).toBe(CLOSE_PATHS.check);
      const back = linksOf(html).filter(({ href }) => href === `/j/${TOKEN}`);
      expect(back.map(({ words }) => words.replace(/^‹\s*/, ""))).toEqual(["Job"]);
    }
  });

  it('Given a job with a rate, when the form opens, then it asks "Price before tax" and has Tax, filled', async () => {
    const { app } = setup({ page: arrived({ start_tax_basis_points: 825 }) });

    const { html, shown } = await openForm(app);

    expect(shown).toContain("Price before tax");
    expect(shown).not.toContain("Customer paid");
    expect(shown).toMatch(/\bTax\b/);
    expect(shown).toContain("Added on top of the price");
    expect(inputOf(html, "tax")).toMatch(/\bvalue="8\.25%?"/);
    expect(sent(html, "start_tax")).toEqual(["825"]);
  });

  it("Given the form, when it is read by a phone, then each amount has a label and a number keyboard, and what must be there is required", async () => {
    const { app } = setup({ page: arrived({ start_tax_basis_points: 825 }) });

    const { html } = await openForm(app);

    for (const name of ["amount", "tax", "parts"]) {
      const input = inputOf(html, name);
      const id = /\bid="([^"]+)"/.exec(input)?.[1];
      expect(input).toContain('inputmode="decimal"');
      expect(id, name).toBeTruthy();
      expect(html).toContain(`<label for="${id}"`);
    }
    for (const name of ["amount", "method", "paid_to"]) {
      expect(inputOf(html, name)).toMatch(/\srequired\b/);
    }
    expect(inputOf(html, "parts")).not.toMatch(/\srequired\b/);
  });

  it("Given no amount, words, $12,50, below zero or over $100,000, when it is checked, then 400, the form again with what was typed, the error at its field, and nothing changes", async () => {
    const { app, saved } = setup({ page: arrived() });

    const answers = [];
    for (const amount of ["", "words", "$12,50", "-5", "100000.01"]) {
      const typed = { amount, method: "zelle", paid_to: "business", parts: "12.5" };
      const checked = await check(app, typed);
      const pressed = await post(app, CLOSE_PATHS.close, wire({ ...typed, ...SEEN }));
      answers.push({ typed, page: checked }, { typed, page: pressed });
    }

    for (const { typed, page } of answers) {
      expect(page.status, typed.amount).toBe(400);
      expect(fieldOfError(page.html, ERRORS.amount)).toBe("amount");
      expect(focused(page.html)).toEqual(["amount"]);
      expect(Object.fromEntries(pressButton(page.html, SEE).body)).toMatchObject(typed);
      for (const field of ["method", "paid_to", "parts"] as const) {
        expect(page.shown).not.toContain(ERRORS[field]);
      }
    }
    expect(saved).toEqual([]);
  });

  it.each([
    ["no method", "method", { method: null }],
    ["no payer", "paid_to", { paid_to: null }],
    ["a method that is not ours", "method", { method: "other" }],
    ["a payer that is not ours", "paid_to", { paid_to: "customer" }],
    ["a bad tax", "tax", { tax: "a lot" }],
    ["a tax over 100", "tax", { tax: "101" }],
    ["bad parts", "parts", { parts: "a few" }],
    ["parts below zero", "parts", { parts: "-1" }],
    ["the amount twice", "amount", { amount: ["150", "15"] }],
    ["the method twice", "method", { method: ["cash", "card"] }],
    ["the payer twice", "paid_to", { paid_to: ["tech", "business"] }],
    ["the parts twice", "parts", { parts: ["1", "2"] }],
    ["the tax twice", "tax", { tax: ["1", "2"] }],
  ] as const)(
    "Given no method, no payer, a method that is not ours, a bad tax, bad parts or a field sent twice, when it is checked, then the same (%s)",
    async (_name, field, change) => {
      const { app, saved } = setup({ page: arrived({ start_tax_basis_points: 825 }) });
      const good = { ...PAID, parts: "12.00", tax: "9", start_tax: "825" };
      const fields: Record<string, string | null | readonly string[]> = { ...good, ...change };
      const body = new URLSearchParams();
      for (const [name, value] of Object.entries(fields)) {
        for (const one of [value ?? []].flat()) body.append(name, one);
      }

      const answers = [];
      for (const path of Object.values(CLOSE_PATHS)) answers.push(await send(app, { path, body }));

      // The job has a tax, so the amount is the price before it.
      const words = field === "amount" ? ERRORS.price : ERRORS[field];
      for (const { status, html, shown } of answers) {
        expect(status).toBe(400);
        expect(shown).toContain(words);
        expect(shown).not.toContain(ERRORS.amount);
        expect(fieldOfError(html, words)).toBe(field);
        expect(focused(html)).toEqual([field]);
        const { [field]: _bad, ...kept } = good;
        expect(Object.fromEntries(pressButton(html, SEE).body)).toMatchObject(kept);
      }
      expect(saved).toEqual([]);
    },
  );

  it("Given a form with nothing in it, or one that is no form, when it is checked, then each field that is missing says so and the first one has the focus", async () => {
    const { app, saved } = setup({ page: arrived() });

    const answers = [
      await post(app, CLOSE_PATHS.check, ""),
      await readPage(
        app.request(CLOSE_PATHS.check, {
          method: "POST",
          headers: { "content-type": "application/json", ...withCookie(COOKIE) },
          body: JSON.stringify(PAID),
        }),
      ),
    ];

    for (const { status, html } of answers) {
      expect(status).toBe(400);
      for (const field of ["amount", "method", "paid_to"] as const) {
        expect(fieldOfError(html, ERRORS[field])).toBe(field);
      }
      expect(html).not.toContain(ERRORS.parts);
      expect(focused(html)).toEqual(["amount"]);
    }
    expect(saved).toEqual([]);
  });

  it("Given no parts, when it is checked, then they count as $0.00", async () => {
    const { app } = setup({ page: arrived() });

    const empty = await check(app);
    const missing = await post(app, CLOSE_PATHS.check, wire(PAID));

    for (const { status, shown } of [empty, missing]) {
      expect(status).toBe(200);
      expect(shown).toContain("You keep $75.00");
      expect(shown).toContain("Left to share $150.00");
      expect(shown).not.toMatch(/Your parts back \$(?!0\.00)/);
    }
  });
});

describe("job link page: the check (B656)", () => {
  it("Given a filled form, when See what you keep is pressed, then the page shows what they keep, what they give, and how it adds up", async () => {
    const { app, saved } = setup({ page: arrived() });

    const { status, html, shown } = await check(app, { ...PAID, parts: "12.00" });

    expect(status).toBe(200);
    for (const words of [
      NAME,
      "Is this right?",
      "You keep $81.00",
      `You owe ${NAME} $69.00`,
      "Customer paid $150.00 in cash",
      "Your parts back $12.00",
      "Left to share $138.00",
      "Your 50% $69.00",
      `Only ${NAME} can change it after you close.`,
    ]) {
      expect(shown).toContain(words);
    }
    expect(shown).not.toMatch(/\bTax\b|\bPrice\b|null|undefined|NaN/);
    expect(html).not.toMatch(/role="alert"/);
    // The check needs nothing of the customer.
    expect(html).not.toMatch(CUSTOMER);
    expect(buttons(barOf(html)).trim()).toBe("Close job");
    expect(pressButton(html, "Close job").path).toBe(CLOSE_PATHS.close);
    expect(saved).toEqual([]);
  });

  // Close job stands where See what you keep was. The real presses were tried in Chromium.
  it("Given a double tap on See what you keep, when the check shows, then its button takes no tap for a moment, also with reduced motion", async () => {
    const { app } = setup({ page: arrived() });

    const form = await openForm(app);
    const { html } = await check(app);

    expect(barOf(html)).toMatch(/<button\b[^>]*class="wait"/);
    expect(barOf(form.html)).not.toContain('class="wait"');
    expect(cssOf(html)).toContain(
      ".wait{animation:wait .6s}@keyframes wait{from,to{pointer-events:none}}",
    );
    expect(cssOf(html)).not.toContain("prefers-reduced-motion");
  });

  it("Given each way to pay, when the check shows, then it says which", async () => {
    const { app } = setup({ page: arrived() });

    const shown: string[] = [];
    for (const method of ["card", "zelle", "check", "venmo"]) {
      shown.push((await check(app, { ...PAID, method })).shown);
    }

    ["card", "zelle", "check", "venmo"].forEach((method, place) => {
      expect(shown[place]).toMatch(
        new RegExp(`Customer paid \\$150\\.00 \\w+ (a )?${method}`, "i"),
      );
    });
  });

  it("Given a tax, when the check shows, then it has the price, the tax, and what the customer paid with it", async () => {
    const { app } = setup({ page: arrived({ start_tax_basis_points: 825 }) });

    // The tax is not touched.
    const { status, shown } = await check(app, { ...PAID, parts: "12.00" });

    expect(status).toBe(200);
    expect(shown).toContain("Customer paid $162.38 in cash");
    expect(shown).toMatch(/Price[^$]*\$150\.00/);
    expect(shown).toMatch(/Tax[^$]*\$12\.38/);
    expect(shown).toContain("You keep $81.00");
    expect(shown).toContain(`You owe ${NAME} $81.38`);
    expect(shown).toContain("Left to share $138.00");
  });

  it('Given parts above the amount, when the check shows, then it says so and the button is "Close anyway"', async () => {
    const { app, saved } = setup({ page: arrived() });
    const typed = { ...PAID, amount: "10.00", parts: "20.00" };

    const above = await check(app, typed);
    const equal = await check(app, { ...typed, parts: "10.00" });
    const { path, body } = pressButton(above.html, "Close anyway");
    const unsure = new URLSearchParams(body);
    unsure.delete("confirm_parts");
    const asked = await send(app, { path, body: unsure });
    const savedWhenAsked = saved.length;
    const sure = await send(app, { path, body });

    expect(above.status).toBe(200);
    expect(above.shown).toContain("The parts cost more than the job.");
    expect(buttons(barOf(above.html)).trim()).toBe("Close anyway");
    expect(body.has("confirm_parts")).toBe(true);
    expect(equal.shown).not.toContain("The parts cost more than the job.");
    expect(buttons(barOf(equal.html)).trim()).toBe("Close job");
    expect(asked.status).toBe(409);
    expect(asked.shown).toContain("The parts cost more than the job.");
    expect(asked.shown).not.toContain("Something changed.");
    expect(buttons(barOf(asked.html)).trim()).toBe("Close anyway");
    expect(savedWhenAsked).toBe(0);
    expect(sure.status).toBe(303);
    expect(saved).toHaveLength(1);
  });

  it('Given a share that pays back in the other direction, when the check shows, then it says "Bright Home Services owes you" and never a negative amount to give', async () => {
    const { app } = setup({ page: arrived() });
    const whole = setup({ page: arrived(), share: { percent: 100, techSharesTax: false } });

    const loss = await check(app, { ...PAID, amount: "10.00", parts: "20.00" });
    const theirs = await check(app, { ...PAID, paid_to: "business", parts: "12.00" });
    const nothing = [await check(whole.app), await check(app, { ...PAID, amount: "0" })];

    expect(loss.shown).toContain("You keep $15.00");
    expect(loss.shown).toContain(`${NAME} owes you $5.00`);
    expect(theirs.shown).toContain(`${NAME} owes you $81.00`);
    for (const { shown } of [loss, theirs]) expect(shown).not.toContain("You owe");
    for (const { shown } of nothing) {
      expect(shown).toContain(`You owe ${NAME} $0.00`);
      expect(shown).not.toContain("-$0.00");
    }
  });

  it("Given Change, when it is pressed, then the form comes back with what was typed, and no amount is ever in the address", async () => {
    const { app, saved } = setup({ page: arrived({ start_tax_basis_points: 825 }) });
    const typed = {
      amount: "$1,150.5",
      method: "check",
      paid_to: "business",
      parts: "12.5",
      tax: "9",
    };

    const shown = await check(app, typed);
    const change = pressButton(shown.html, "Change");
    const back = await send(app, change);

    expect(back.status).toBe(200);
    const again = pressButton(back.html, SEE);
    expect(Object.fromEntries(again.body)).toEqual({ ...typed, start_tax: "825" });
    // With "=": the style has the name too.
    expect(back.html).not.toMatch(/role="alert"|aria-invalid=/);
    // A press with GET, or a link, would put them there.
    expect([change.path, again.path, pressButton(shown.html, "Close job").path]).toEqual([
      CLOSE_PATHS.check,
      CLOSE_PATHS.check,
      CLOSE_PATHS.close,
    ]);
    for (const { href } of [...linksOf(shown.html), ...linksOf(back.html)]) {
      // The secret token is random and can hold a short number.
      expect(href.replaceAll(TOKEN, "")).not.toMatch(/\?|150/);
    }
    expect(saved).toEqual([]);
  });

  it('Given the owner changed the share after the check, when Close job is pressed, then 409 with the new numbers and "Something changed. Check the numbers again.", and pressing again closes', async () => {
    const { app, share, saved } = setup({ page: arrived() });
    const before = await check(app, { ...PAID, parts: "12.00" });
    share.percent = 40;

    const asked = await pressOn(app, before, "Close job");
    const savedWhenAsked = saved.length;
    const again = await pressOn(app, asked, "Close job");

    expect(asked.status).toBe(409);
    const alert = /<(\w+)\b[^>]*role="alert"[^>]*>([\s\S]*?)<\/\1>/i.exec(asked.html)?.[2] ?? "";
    expect(shownText(alert).trim()).toBe("Something changed. Check the numbers again.");
    for (const words of ["You keep $67.20", `You owe ${NAME} $82.80`, "Your 40% $55.20"]) {
      expect(asked.shown).toContain(words);
    }
    expect(asked.shown).not.toMatch(/\$81\.00|\$69\.00|50%/);
    expect(asked.html).not.toMatch(CUSTOMER);
    expect(savedWhenAsked).toBe(0);
    expect(again.status).toBe(303);
    expect(saved).toEqual([
      expect.objectContaining({ amount_cents: 15_000, tech_percent: 40, tech_share_cents: 6_720 }),
    ]);
  });

  it.each([
    ["none", null],
    ["one missing", { seen_move: null }],
    ["words", { seen_keep: "all" }],
    ["another form of a number", { seen_total: "15e3" }],
    ["made up", { seen_keep: "15000", seen_move: "0" }],
    ["sent twice", { seen_percent: ["50", "50"] }],
  ] as const)(
    "Given hidden numbers that are missing or made up, when Close job is pressed, then it asks again and nothing is saved (%s)",
    async (_name, change) => {
      const { app, saved } = setup({ page: arrived() });
      const seen: Record<string, string | null | readonly string[]> = change
        ? { ...SEEN, ...change }
        : {};
      const body = new URLSearchParams({ ...PAID, parts: "" });
      for (const [name, value] of Object.entries(seen)) {
        for (const one of [value ?? []].flat()) body.append(name, one);
      }

      const { status, html, shown } = await send(app, { path: CLOSE_PATHS.close, body });

      expect(status).toBe(409);
      expect(shown).toContain("Something changed. Check the numbers again.");
      expect(shown).toContain("You keep $75.00");
      expect(Object.fromEntries(pressButton(html, "Close job").body)).toMatchObject(SEEN);
      expect(saved).toEqual([]);
    },
  );
});

describe("job link page: closed (B656)", () => {
  /** The browser's clock is not asked: `now` is the server's. */
  const openAt = async (now: string, page: Answer) => {
    vi.useFakeTimers({ now: new Date(now), toFake: ["Date"] });
    return open(setup({ page }).app, { cookie: COOKIE });
  };

  it("Given Close job is pressed, when it is saved, then 303 to the link's own address, which shows `page-6`; the same press again does the same", async () => {
    const { app, callsOf, saved } = setup({ page: arrived() });
    const before = await check(app, { ...PAID, parts: "12.00" });

    const answers = [
      await pressOn(app, before, "Close job"),
      await pressOn(app, before, "Close job"),
    ];
    const after = await open(app, { cookie: COOKIE });

    for (const { status, headers } of answers) {
      expect([status, headers.get("location")]).toEqual([303, `/j/${TOKEN}`]);
    }
    // A page the browser keeps in memory still has the customer. Cookies stay: they open the money.
    expect(answers.map(({ headers }) => headers.get("clear-site-data"))).toEqual([
      '"cache"',
      '"cache"',
    ]);
    expect([before, after].map(({ headers }) => headers.get("clear-site-data"))).toEqual([
      null,
      null,
    ]);
    expect(saved).toEqual([
      expect.objectContaining({
        amount_cents: 15_000,
        payment_method: "cash",
        paid_to: "tech",
        tech_share_cents: 8_100,
      }),
    ]);
    expect(callsOf("close_job_link")[0]?.slice(0, 3)).toEqual([
      "system",
      hash(TOKEN),
      hash(COOKIE),
    ]);
    expect(after.status).toBe(200);
    for (const words of [
      NAME,
      "Nice work, Ray. You keep $81.00",
      `You owe ${NAME} $69.00`,
      "Customer paid $150.00 in cash",
      "Your parts back $12.00",
      `The customer's details are gone from this page. Something wrong? Call ${NAME}.`,
      "Sent with Servlex",
    ]) {
      expect(after.shown).toContain(words);
    }
    expect(after.shown).not.toMatch(
      /This job is closed|\bTax\b|Get your jobs in one app|Run your own business|null|undefined/,
    );
    expect(after.html).not.toMatch(/<(form|button|input)\b/i);
    expect(after.html).not.toMatch(CUSTOMER);
  });

  it.each([
    // The same day in Chicago, already the next one in UTC.
    ["2026-12-28T22:05:00+00:00", "2026-12-29T05:00:00Z", "America/Chicago", "4:05 PM"],
    [
      "2026-12-28T22:05:00+00:00",
      "2026-12-29T07:00:00Z",
      "America/Chicago",
      "Mon, Dec 28, 4:05 PM",
    ],
    // The same day in UTC, already another one in Chicago.
    [
      "2026-12-29T03:30:00+00:00",
      "2026-12-29T15:00:00Z",
      "America/Chicago",
      "Mon, Dec 28, 9:30 PM",
    ],
    ["2026-12-28T22:05:00+00:00", "2026-12-28T23:00:00Z", "America/New_York", "5:05 PM"],
  ])(
    'Given a job closed today or another day, when the page opens, then the time is the business\'s: "Job closed, 4:05 PM", or "Job closed, Mon, Dec 28, 4:05 PM" (%s read at %s in %s)',
    async (closed_at, now, time_zone, words) => {
      const { shown } = await openAt(now, closed({ closed_at, time_zone }));

      expect(shown).toContain(`Job closed, ${words} `);
    },
  );

  it("Given a tax, no parts, a share the business gives, or a removed person, when the closed page opens, then it has the rows there are", async () => {
    const now = "2026-12-28T23:00:00Z";
    const tax = { tax_basis_points: 825, tax_cents: 1_238, balance_change_cents: -8_138 };

    const taxed = await openAt(now, closed(tax));
    const bare = await openAt(now, closed({ tech_parts_cents: 0 }));
    const theirs = await openAt(now, closed({ paid_to: "business", balance_change_cents: 8_100 }));
    const nobody = await openAt(now, closed({ name: null }));

    expect(taxed.shown).toContain("Customer paid $162.38 in cash");
    expect(taxed.shown).toMatch(/Tax[^$]*\$12\.38/);
    expect(taxed.shown).toContain(`You owe ${NAME} $81.38`);
    expect(bare.shown).not.toMatch(/parts|\bTax\b/i);
    expect(theirs.shown).toContain(`${NAME} owes you $81.00`);
    expect(theirs.shown).not.toContain("You owe");
    expect(nobody.shown).toContain("Nice work. You keep $81.00");
    expect(nobody.shown).not.toMatch(/Ray|null|undefined/);
  });

  // The whole way with the owner's correction is in job-link.page.db.test.ts.
  it("Given the owner corrected the amount, when the page opens, then it shows the corrected amounts", async () => {
    const corrected = closed({
      amount_cents: 20_000,
      tech_share_cents: 10_600,
      balance_change_cents: -9_400,
    });

    const { shown } = await openAt("2026-12-28T23:00:00Z", corrected);

    expect(shown).toContain("You keep $106.00");
    expect(shown).toContain(`You owe ${NAME} $94.00`);
    expect(shown).toContain("Customer paid $200.00 in cash");
  });

  it("Given a business with no phone, when the closed page opens, then it says Ask, not Call", async () => {
    const page = closed({}, { business: { ...business, phone: null } });

    const { html, shown } = await openAt("2026-12-28T23:00:00Z", page);

    expect(shown).toContain(`Something wrong? Ask ${NAME}.`);
    expect(html).not.toContain("tel:");
  });

  it.each([
    ["accepted", taken()],
    ["on the way", taken({}, { status: "on_the_way" })],
    ["closed", closed()],
    ["closed with no split", state("done", { was_taken: true })],
  ])(
    "Given a job that is not arrived or is closed, when the form, the check or the close is asked for, then 303 to the link's address and nothing changes (%s)",
    async (_name, page) => {
      const { app, saved } = setup({ page });

      const answers = [await openForm(app)];
      for (const path of Object.values(CLOSE_PATHS)) {
        answers.push(await post(app, path, GOOD_CLOSE), await post(app, path, "amount=words"));
        answers.push(await post(app, path, `${GOOD_CLOSE}&change=1`));
      }

      for (const { status, headers, html } of answers) {
        expect([status, headers.get("location")]).toEqual([303, `/j/${TOKEN}`]);
        expect(html).toBe("");
      }
      expect(saved).toEqual([]);
    },
  );
});

/** Never cached, indexed or framed, no referrer, no script. */
function expectClosedOff({ headers, html, status }: Page) {
  expect(headers.get("cache-control"), `${status}`).toBe("no-store");
  expect(headers.get("referrer-policy")).toBe("no-referrer");
  expect(headers.get("x-robots-tag")).toBe("noindex");
  if (status === 303) return;
  const csp = headers.get("content-security-policy") ?? "";
  for (const rule of ["default-src 'none'", "frame-ancestors 'none'", "form-action 'self'"]) {
    expect(csp).toContain(rule);
  }
  expect(csp).not.toMatch(/script-src/);
  expect(html).not.toMatch(/<script\b/i);
}

describe("job link page: the close, only this browser (B656)", () => {
  /** The three, filled well and badly. */
  const askAll = async (app: App, cookie: string | null = COOKIE) => [
    await openForm(app, { cookie }),
    await post(app, CLOSE_PATHS.check, GOOD_CLOSE, { cookie }),
    await post(app, CLOSE_PATHS.close, GOOD_CLOSE, { cookie }),
    await post(app, CLOSE_PATHS.check, "", { cookie }),
    await post(app, CLOSE_PATHS.close, "amount=words", { cookie }),
    await post(app, CLOSE_PATHS.check, `${GOOD_CLOSE}&change=1`, { cookie }),
  ];

  it.each([
    ...over.filter(([name]) => name !== "done"),
    ["ended", nameless("ended"), 410, ["This link has ended"]] as (typeof over)[number],
    ["unknown", nameless("not_found"), 404, ["This link does not work"]] as (typeof over)[number],
  ])(
    "Given a link that is over, another browser or an unknown token, when any of the three is asked for, then the page of the state, with its status (%s)",
    async (_name, page, status, words) => {
      const { app, saved } = setup({ page });

      const answers = [...(await askAll(app)), ...(await askAll(app, null))];

      expect(answers.map((answer) => answer.status)).toEqual(Array(12).fill(status));
      for (const { html, shown, headers } of answers) {
        // The page of the state, not the router's own 404.
        expect(headers.get("cache-control")).toBe("no-store");
        expect(shown).toContain(words[0]);
        expect(html).not.toMatch(/<(form|button|input)\b/i);
        expect(html).not.toMatch(CUSTOMER);
        expect(shown).not.toContain("$");
      }
      expect(saved).toEqual([]);
    },
  );

  it.each([
    ["waiting", waiting()],
    ["new_browser", state("new_browser", { was_taken: true })],
  ])(
    "Given a link that waits for digits, when any of the three is asked for, then 200 with the digits and nothing changes (%s)",
    async (_name, page) => {
      const { app, saved } = setup({ page });

      const answers = await askAll(app);

      for (const { status, shown } of answers) {
        expect(status).toBe(200);
        expect(shown).toContain("Last 4 digits of your phone");
        expect(shown).not.toMatch(/\$|Is this right|Customer paid/);
      }
      expect(saved).toEqual([]);
    },
  );

  it("Given a token of another shape, when any of the three is asked for, then 404 and the database is not asked", async () => {
    const { app, db } = setup({ page: arrived() });
    const token = TOKEN.slice(1);

    const answers = [
      await openForm(app, { token }),
      await post(app, `/j/${token}/close/check`, GOOD_CLOSE),
      await post(app, `/j/${token}/close`, GOOD_CLOSE),
    ];

    for (const { status, shown } of answers) {
      expect(status).toBe(404);
      expect(shown).toContain("This link does not work");
    }
    expect(db.calls).toEqual([]);
  });

  it.each(["cross-site", "same-site"])(
    "Given a press that another website sent (%s), when it arrives, then 403 and nothing changes, for both",
    async (site) => {
      const { app, db } = setup({ page: arrived() });
      const headers = { "sec-fetch-site": site };

      const answers = [];
      for (const path of Object.values(CLOSE_PATHS)) {
        answers.push(await post(app, path, GOOD_CLOSE, { headers }));
      }

      for (const { status, shown } of answers) {
        expect(status).toBe(403);
        expect(shown).toContain("This press came from another website. Nothing changed.");
      }
      expect(db.calls).toEqual([]);
    },
  );

  it("Given any of the new pages, when it answers, then it is never cached, indexed or framed, sends no referrer, and no log has the token, cookie or amounts", async () => {
    // Long amounts: a time in the log can hold a short one by chance.
    const typed = { ...PAID, amount: "90173.45", parts: "1234.56" };
    const world = setup({ page: arrived() });
    const down = setup({ dbDown: true });
    const old = setup({ page: state("replaced") });

    const pages = [await openForm(world.app)];
    const shown = await check(world.app, typed);
    pages.push(shown, await pressOn(world.app, shown, "Change"));
    pages.push(await post(world.app, CLOSE_PATHS.check, wire({ ...typed, method: "gold" })));
    pages.push(await post(world.app, CLOSE_PATHS.close, wire(typed)));
    pages.push(await pressOn(world.app, shown, "Close job"));
    pages.push(await open(world.app, { cookie: COOKIE }));
    const statuses = pages.map(({ status }) => status);
    for (const { app } of [down, old]) {
      pages.push(await openForm(app));
      for (const path of Object.values(CLOSE_PATHS)) pages.push(await post(app, path, wire(typed)));
    }
    const tooBig = [];
    for (const path of Object.values(CLOSE_PATHS)) {
      tooBig.push(await post(world.app, path, `amount=${"1".repeat(2_000)}`));
    }

    expect(statuses).toEqual([200, 200, 200, 400, 409, 303, 200]);
    expect(tooBig.map(({ status }) => status)).toEqual([413, 413]);
    for (const page of [...pages, ...tooBig]) expectClosedOff(page);
    const written = [world, down, old].flatMap(({ lines }) => lines).join("\n");
    expect(written).toContain("/j/:token/close/check");
    expect(written).toMatch(/\/j\/:token\/close"/);
    for (const secret of [
      TOKEN,
      hash(TOKEN),
      COOKIE,
      hash(COOKIE),
      "90173.45",
      "9017345",
      "1234.56",
      "Ray",
    ]) {
      expect(written, secret).not.toContain(secret);
    }
    expect(written).not.toMatch(CUSTOMER);
  });

  it("Given the database is down, when Close job is pressed, then 503 with a page that says to open the link again to see if it was saved", async () => {
    const { app, lines, captured } = setup({ dbDown: true });

    const pressed = await post(app, CLOSE_PATHS.close, GOOD_CLOSE);
    const others = [await openForm(app), await post(app, CLOSE_PATHS.check, GOOD_CLOSE)];

    for (const { status, headers, shown } of [pressed, ...others]) {
      expect(status).toBe(503);
      expect(headers.get("content-type")).toMatch(/^text\/html/);
      expect(shown).toContain("Try again in a minute");
    }
    expect(pressed.shown).toMatch(/Open the link again to see if .* was saved\./);
    expect(pressed.shown).not.toMatch(/nothing (was |has )?changed/i);
    expect(captured).toHaveLength(3);
    expect(lines.join() + JSON.stringify(captured)).not.toContain(TOKEN);
  });
});

describe("job link page: the close, what people typed (B656)", () => {
  it("Given a name of the business with HTML in it, or amounts, when any of the pages shows, then they are text", async () => {
    const named = { ...business, name: "Locks <b>&</b> Keys" };
    const { app } = setup({ page: { ...arrived(), business: named } });
    const after = setup({ page: closed({ name: "<i>Ray</i>" }, { business: named }) });
    const markup = '"><u>5';

    const form = await openForm(app);
    const bad = await check(app, { amount: markup, parts: markup });
    const good = await check(app);
    const done = await open(after.app, { cookie: COOKIE });

    expect([form, bad, good, done].map(({ status }) => status)).toEqual([200, 400, 200, 200]);
    for (const { html } of [form, bad, good, done]) {
      expect(html).toContain("Locks &lt;b&gt;&amp;&lt;/b&gt; Keys");
      expect(html).not.toMatch(/<b>&|<u>5|<i>Ray/);
    }
    // Still what was typed, in the field.
    expect(Object.fromEntries(pressButton(bad.html, SEE).body)).toMatchObject({
      amount: markup,
      parts: markup,
    });
    expect(done.html).toContain("&lt;i&gt;Ray");
  });

  // The real look is checked by eye at 320 and 390 px, on the pictures in the PR.
  it("Given a phone 320 px wide, when the form, the check and the closed page open with $100,000.00 and long names, then nothing is cut and the main button is in reach", async () => {
    const long = "Bartholomew".repeat(12);
    const named = { ...business, name: `${long}b` };
    const { app } = setup({ page: { ...arrived(), business: named } });
    const after = setup({
      page: closed(
        { name: `${long}n`, amount_cents: 10_000_000, tech_share_cents: 5_000_600 },
        { business: named },
      ),
    });

    const form = await openForm(app);
    const shown = await check(app, { ...PAID, amount: "$100,000.00" });
    const done = await open(after.app, { cookie: COOKIE });

    expect(form.shown).toContain(`${long}b has it`);
    expect(shown.shown).toContain("Customer paid $100,000.00 in cash");
    expect(shown.shown).toContain(`You owe ${long}b $50,000.00`);
    expect(done.shown).toContain(`Nice work, ${long}n. You keep $50,006.00`);
    for (const { html } of [form, shown, done]) {
      const css = cssOf(html);
      expect(html).toMatch(/<meta name="viewport" content="width=device-width, initial-scale=1"/);
      expect(css).toMatch(/overflow-wrap:\s*anywhere/);
      expect(css).not.toMatch(/text-overflow|white-space:\s*nowrap|line-clamp/);
    }
    for (const [page, button] of [
      [form, SEE],
      [shown, "Close job"],
    ] as const) {
      expect(cssOf(page.html)).toMatch(/\.bar\{[^}]*position:\s*sticky[^}]*bottom:\s*0/);
      expect(buttons(barOf(page.html)).trim()).toBe(button);
    }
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
