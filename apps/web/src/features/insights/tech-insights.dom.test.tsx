// Spec: agent-os/specs/2026-12-23-0012-web-insights (B460): one tech's page,
// `/insights/techs/<id>?month=…`. The page with its hooks in happy-dom on a small test router; the
// API and the signed in person are fakes. Assumed: the door exports `TechPage`, which reads the
// route's `techId` param and the search's `month`. Markup: test/insights-page.fake.tsx.
import type { ListedBalance, OwnerInsights, TeamMember } from "@jovi/shared";
import { listBalances, listMembers } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  arrow,
  B,
  banner,
  button,
  changeBusinesses,
  endPage,
  failed,
  freshPage,
  goTo,
  holding,
  keptCard,
  linkNamed,
  never,
  number,
  OWNER,
  ok,
  openPage,
  press,
  read,
  reload,
  says,
  sentTo,
  shown,
  shownMonth,
  signIn,
  startPage,
  texts,
  title,
  topic,
  topicRow,
  url,
} from "../../../test/insights-page.fake";
import {
  DANI,
  daniValue,
  finishedValue,
  MIKE,
  numbersOf,
  SMART_LOCK,
} from "../../../test/owner-insights.fake";
import { LinkProvider } from "../ui";
import * as insights from ".";

vi.mock("../../api", async () => (await import("../../../test/insights-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/insights-page.fake")).fakeAuth);

const EVERYTHING = [...OWNER, "balance.view_all", "team.manage"];
const PHONE = "+15125550142";
const page = (techId: string, month?: string) =>
  `/insights/techs/${techId}${month ? `?month=${month}` : ""}`;
const open = (at = page(DANI, "2026-12")) => {
  // Read by name, so a missing page fails each test on what it should show, not on the import.
  const { TechPage } = insights as unknown as { TechPage?: () => React.ReactNode };
  return openPage(
    {
      month: insights.InsightsPage,
      history: insights.ArchivePage,
      compare: insights.ComparePage,
      tech: TechPage ?? (() => null),
      LinkProvider,
    },
    at,
  );
};

/** The button is there and can be pressed. */
const isOn = (name: string) => {
  const one = button(name) as HTMLButtonElement | undefined;
  return one !== undefined && !one.disabled && one.getAttribute("aria-disabled") !== "true";
};

/** Who is signed in: the owner, not a tech of the list. */
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const WHERE = "Where the money from Dani's jobs went";
const MONEY = "Where the money went";
const SAME = "The same job, next to your other techs";
const TYPES = "What you kept, by job type";
const AREAS = "What you kept, by area";
const PAID = "Who the customer paid";

const answer = (parts: Partial<OwnerInsights>) => {
  api.answers.getOwnerInsights = () => ok(daniValue(parts));
};
const { nextToTechs } = daniValue();
if (!nextToTechs) throw new Error("one tech's answer has the others");
const withSameJob = (sameJob: Partial<typeof nextToTechs.sameJob>) =>
  answer({ nextToTechs: { ...nextToTechs, sameJob: { ...nextToTechs.sameJob, ...sameJob } } });

const owes = (balanceCents: number) => {
  const balances: ListedBalance[] = [
    { techId: MIKE, techName: "Mike", balanceCents: 99900, jobs: 4, settledAt: null },
    { techId: DANI, techName: "Dani", balanceCents, jobs: 1, settledAt: null },
  ];
  api.answers.listBalances = () => ok(listBalances.response.schema.parse({ balances }));
};
const member = (userId: string, phone: string | null): TeamMember => ({
  userId,
  name: userId === DANI ? "Dani" : "Mike",
  phone,
  roleKey: "technician",
  roleName: "Technician",
  manages: false,
  takesJobs: true,
  active: true,
  techPercent: 35,
  percentInUse: 35,
  openJobs: 0,
  loginEmail: null,
  notes: null,
});
const phoneIs = (phone: string | null) => {
  const members = [member(MIKE, "+15125550199"), member(DANI, phone)];
  api.answers.listMembers = () => ok(listMembers.response.schema.parse({ members }));
};
/** The team as the API answers it, with Dani's id in this role. */
const membersWith = (roleKey: "owner" | "technician") => {
  const one = { ...member(DANI, PHONE), roleKey, manages: roleKey === "owner" };
  return ok(listMembers.response.schema.parse({ members: [member(MIKE, null), one] }));
};
/** The line under the tech's name. */
const subtitle = () =>
  read(document.querySelector("header h1")?.closest("header")?.querySelector("p"));

beforeEach(() => {
  startPage();
  vi.setSystemTime(new Date("2026-12-22T18:00:00Z"));
  signIn({ [A]: EVERYTHING }, OLIVE);
  api.answers.getOwnerInsights = ({ query }) => {
    if (query?.techId === undefined) return ok(finishedValue("2026-12"));
    if (query.techId !== DANI) return failed("not_found");
    const month = query.month ?? "2026-12";
    return month === "2026-12"
      ? ok(daniValue())
      : ok(
          finishedValue(String(month), numbersOf(1130000, 640000, 350000, 49, 2), {
            tech: daniValue().tech,
            techs: null,
            nextToTechs,
          }),
        );
  };
  owes(-31000);
  phoneIs(PHONE);
});
afterEach(endPage);

describe("one tech", () => {
  it('Given Dani at 35%, then the header reads "35% share, only jobs for Bright Home"; given no percent, only the second part', async () => {
    await open();
    const [name, line] = [title(), shown()];
    answer({ tech: { techId: DANI, name: "Dani", techPercent: null } });

    await reload();

    expect(name).toBe("Dani");
    expect(line).toContain("35% share, only jobs for Bright Home");
    expect(shown()).toMatch(/only jobs for Bright Home/i);
    expect(shown()).not.toMatch(/% share/);
  });

  // Spec: agent-os/specs/2026-12-26-0230-owner-no-split-words (B690), Web: Insights of one tech.
  it('Given Olive, the owner, at 35%, then the header reads "No split (owner), only jobs for Bright Home"; with no business name, "No split (owner)"', async () => {
    api.answers.listMembers = () => membersWith("owner");
    await open();
    const named = subtitle();
    freshPage();
    api.answers.listMyBusinesses = () => failed("internal");

    await open();

    expect(named).toBe("No split (owner), only jobs for Bright Home");
    expect(subtitle()).toBe("No split (owner)");
  });

  it.each([
    ["is still being read", () => never()],
    ["can't be read", () => failed("internal")],
  ])(
    'Given the team %s, then no percent and no "No split" shows, only the business',
    async (_how, listed) => {
      api.answers.listMembers = listed;

      await open();

      expect(subtitle()).toBe("Only jobs for Bright Home");
    },
  );

  it('Given no `team.manage`, then the team is not asked and the line starts "35% share"', async () => {
    signIn({ [A]: [...OWNER, "balance.view_all"] });
    api.answers.listMembers = () => membersWith("owner");

    await open();

    expect(sentTo("listMembers")).toEqual([]);
    expect(subtitle()).toMatch(/^35% share/);
  });

  it("Given Olive owns business A and is a tech in B, when B's page shows her, then her percent shows as any tech's", async () => {
    signIn({ [B]: EVERYTHING });
    api.answers.listMembers = ({ query }) =>
      membersWith(query?.businessId === A ? "owner" : "technician");

    await open();

    expect(sentTo("listMembers").map((one) => one?.businessId)).toEqual([B]);
    expect(subtitle()).toMatch(/^35% share/);
  });

  it("Given the tech page, then it asks with that `techId` and its titles name the tech", async () => {
    await open();

    expect(sentTo("getOwnerInsights")).toContainEqual({
      businessId: A,
      month: "2026-12",
      techId: DANI,
    });
    expect(texts(keptCard())[0]).toBe("You kept from Dani's jobs");
    expect(texts(keptCard())).toContain("$4,047");
    expect(says(WHERE)).toBe("You keep $57 of every $100 Dani charges");
    expect(holding("Dani's pay", topic(WHERE))).toBeDefined();
    expect(says(TYPES)).toMatch(/Lockout.*Dani.*the most|Dani.*the most.*Lockout/);
    expect(says(AREAS)).toBe("Dani earns you the most in Austin");
    expect(says(PAID)).toBe("$3,105 went to Dani, $4,030 to you");
    // Cards of the whole business are not here.
    for (const other of ["Your techs", "When customers need you", "What got away"]) {
      expect(topic(other), other).toBeUndefined();
    }
    expect(shown()).not.toContain("How they found you");
    expect(shown()).not.toContain("Monthly technician payroll");
  });

  it('Given `charges_more` by $17, then the title reads "Dani charges $17 more for" that job type, and that price is marked; `charges_less` and `same_price` have their own words', async () => {
    await open();
    const more = says(SAME);
    const look = (row: string, price: string) =>
      holding(price, topicRow(SAME, row))?.getAttribute("class");
    const marked = look("Smart lock install", "$316");
    const plain = look("Lockout", "$145");
    withSameJob({ title: { kind: "charges_less", jobTypeId: SMART_LOCK, differenceCents: 1700 } });
    await reload();
    const less = says(SAME);
    withSameJob({ title: { kind: "same_price" } });

    await reload();

    expect(more).toMatch(/^Dani charges \$17 more for .*Smart lock install/i);
    expect([marked, plain].every((one) => one !== undefined)).toBe(true);
    expect(marked).not.toBe(plain);
    expect(less).toMatch(/^Dani charges \$17 less for .*Smart lock install/i);
    expect(says(SAME)).toMatch(/\bsame\b/i);
    expect(says(SAME)).not.toMatch(/\$|more|less/);
    expect(says(SAME)).not.toBe(SAME);
  });

  it('Given a job type with `isTooFew`, then its row says "Too few to compare"; given no price of others, then "—"', async () => {
    await open();
    const few = read(topicRow(SAME, "Safe opening"));
    const enough = read(topicRow(SAME, "Lockout"));
    withSameJob({
      rows: nextToTechs.sameJob.rows.map((row) =>
        row.isTooFew ? { ...row, othersAverageCents: null } : row,
      ),
    });

    await reload();

    expect(few).toContain("Too few to compare");
    for (const value of ["2", "$463", "$418"]) expect(few).toContain(value);
    expect(enough).not.toContain("Too few");
    for (const value of ["12", "$145", "$158"]) expect(enough).toContain(value);
    expect(texts(topicRow(SAME, "Safe opening"))).toContain("—");
  });

  it('Given a team average, then Average job reads "$219 for the team"; given `team` null, then no such line', async () => {
    await open();
    const withTeam = [number("Average job"), number("Charged"), number("Canceled")];
    answer({ nextToTechs: { ...nextToTechs, team: null } });

    await reload();

    expect(withTeam).toEqual([
      ["$223", "$219 for the team"],
      ["$7,135", "$8,070 by Nov 22"],
      ["3", "9% of jobs, 5% by Nov 22"],
    ]);
    expect(number("Average job")?.[0]).toBe("$223");
    expect(shown()).not.toContain("for the team");
  });

  it('Given Dani\'s balance of -31000, then the last line reads "Dani owes you $310.00 now" and Settle up opens his step on Money; given 6300, "You owe Dani $63.00 now"; given 0 or no `balance.view_all`, no line', async () => {
    await open();
    const owesYou = read(topic(PAID));
    const href = linkNamed("Settle up")?.getAttribute("href");
    owes(6300);
    await reload();
    const youOwe = read(topic(PAID));
    owes(0);
    await reload();
    const even = [read(topic(PAID)), linkNamed("Settle up")] as const;
    owes(-31000);
    signIn({ [A]: [...OWNER, "team.manage"] });
    freshPage();
    api.sent.length = 0;

    await open();

    expect(owesYou).toContain("Dani owes you $310.00 now");
    expect(href).toBe(`/money?settle=${DANI}&business=${A}`);
    expect(youOwe).toContain("You owe Dani $63.00 now");
    expect(even[0]).toContain("Card");
    expect(even[0]).not.toMatch(/\bowes?\b/i);
    expect(even[1]).toBeUndefined();
    expect(says(PAID)).toBe("$3,105 went to Dani, $4,030 to you");
    expect(read(topic(PAID))).not.toMatch(/\bowes?\b/i);
    expect(linkNamed("Settle up")).toBeUndefined();
    expect(sentTo("listBalances")).toEqual([]);
  });

  it("Given a tech with no job in the month, then the page still says what they owe, with Settle up; even, then no line", async () => {
    api.answers.getOwnerInsights = () => ok(daniValue({ numbers: numbersOf(0, 0, 0, 0, 0) }));
    await open();
    const owed = shown();
    const href = linkNamed("Settle up")?.getAttribute("href");
    owes(0);

    await reload();

    expect(owed).toContain("No collected revenue in this period");
    expect(owed).toContain("Dani owes you $310.00 now");
    expect(href).toBe(`/money?settle=${DANI}&business=${A}`);
    expect(shown()).toContain("No collected revenue in this period");
    expect(shown()).not.toMatch(/\bowes?\b/i);
    expect(linkNamed("Settle up")).toBeUndefined();
  });

  it("Given Money shows another business, then there is no balance line", async () => {
    // Insights shows B, the first with `analytics.view_all`; Money shows A.
    signIn({ [A]: ["balance.view_all"], [B]: EVERYTHING });

    await open();

    expect(sentTo("getOwnerInsights").at(-1)).toMatchObject({ businessId: B, techId: DANI });
    expect(says(PAID)).toBe("$3,105 went to Dani, $4,030 to you");
    expect(read(topic(PAID))).not.toMatch(/\bowes?\b/i);
  });

  it("Given `team.manage` and a phone, then Call is a `tel:` link to it; else there is no Call", async () => {
    await open();
    const call = linkNamed("Call")?.getAttribute("href");
    phoneIs(null);
    await reload();
    const noPhone = [title(), linkNamed("Call")];
    phoneIs(PHONE);
    signIn({ [A]: [...OWNER, "balance.view_all"] });
    freshPage();
    api.sent.length = 0;

    await open();

    expect(call).toBe(`tel:${PHONE}`);
    expect(noPhone).toEqual(["Dani", undefined]);
    expect(title()).toBe("Dani");
    expect(linkNamed("Call")).toBeUndefined();
    expect(sentTo("listMembers")).toEqual([]);
  });

  it("Given the owner's own page, then there is no Call: nobody calls themselves (B882)", async () => {
    signIn({ [A]: EVERYTHING }, DANI);

    await open();

    expect(title()).toBe("Dani");
    expect(sentTo("listMembers")).toHaveLength(1);
    expect(linkNamed("Call")).toBeUndefined();
  });

  it("Given Export, then the file is asked for that tech's jobs of that month only", async () => {
    await open(page(DANI, "2026-11"));

    await press(button("Export to Excel"));

    expect(sentTo("exportJobs")).toEqual([
      {
        businessId: A,
        from: "2026-11-01T05:00:00.000Z",
        to: "2026-12-01T06:00:00.000Z",
        statuses: ["done", "canceled"],
        techIds: [DANI],
      },
    ]);
    // The count that picks the queue is of the same jobs.
    expect(sentTo("searchJobs")).toMatchObject([{ techIds: [DANI] }]);
  });

  it("Given a job type, area, month or payment row on this page, then it is no link", async () => {
    await open();

    expect(topicRow(TYPES, "Lockout")).toBeDefined();
    expect(topicRow(AREAS, "Austin")).toBeDefined();
    expect(topicRow(PAID, "Card")).toBeDefined();
    expect(topic(WHERE)).toBeDefined();
    expect(document.querySelectorAll('a[href^="/jobs"]')).toHaveLength(0);
    for (const name of [WHERE, SAME, TYPES, AREAS]) {
      expect(topic(name)?.querySelector("a"), name).toBeNull();
    }
  });

  it("Given Back, then Insights opens on the same month", async () => {
    await open(page(DANI, "2026-11"));

    await press(document.querySelector('a[href^="/insights?"]'));

    expect(url()).toBe("/insights?month=2026-11");
    expect(title()).toBe("Insights");
  });

  it("Given an id that is no tech of this business, or not an id, then the page says the tech wasn't found, with the way back", async () => {
    await open(page(MIKE, "2026-12"));
    const stranger = [shown(), document.querySelector('a[href^="/insights"]')] as const;
    freshPage();
    api.sent.length = 0;

    await open(page("not-an-id", "2026-12"));

    expect(stranger[0]).toMatch(/tech.*(wasn't|not) found/i);
    expect(stranger[1]).not.toBeNull();
    expect(shown()).toMatch(/tech.*(wasn't|not) found/i);
    expect(document.querySelector('a[href^="/insights"]')).not.toBeNull();
    expect(sentTo("getOwnerInsights").filter((one) => one?.techId !== undefined)).toEqual([]);
    // Nor whose phone or balance it could be.
    expect(sentTo("listMembers")).toEqual([]);
    expect(sentTo("listBalances")).toEqual([]);
  });

  it("Given the balance or the phone fails to load, then the page still shows without that line or button", async () => {
    api.answers.listBalances = () => failed("internal");
    api.answers.listMembers = () => failed("internal");

    await open();

    expect(texts(keptCard())).toContain("$4,047");
    expect(topicRow(PAID, "Card")).toBeDefined();
    expect(read(topic(PAID))).not.toMatch(/\bowes?\b/i);
    expect(linkNamed("Call")).toBeUndefined();
    expect(shown()).not.toMatch(/couldn't (load|refresh)/i);
  });
});

describe("one tech: month and states", () => {
  it("Given the arrows, then earlier and later change the URL's month and stay on the tech", async () => {
    await open(page(DANI));

    await press(arrow("earlier"));

    expect(url()).toBe(page(DANI, "2026-11"));
    expect(shownMonth()).toBe("November 2026");
    expect(sentTo("getOwnerInsights").at(-1)).toEqual({
      businessId: A,
      month: "2026-11",
      techId: DANI,
    });
  });

  it.each([
    ["loading", never, "Calculating revenue…"],
    ["error", () => failed("internal"), "Reports couldn't load"],
  ])(
    "Given %s, then the page shows what Insights shows, in the same words",
    async (_, reply, line) => {
      api.answers.getOwnerInsights = reply;

      await open();

      expect(shown()).toContain(line);
      expect(topic(PAID)).toBeUndefined();
    },
  );

  it("Given a failed reload, then the held numbers stay under the banner", async () => {
    await open();
    api.answers.getOwnerInsights = () => failed("internal");

    await reload();

    expect(shown()).toContain("Couldn't refresh");
    expect(texts(keptCard())).toContain("$4,047");
  });

  it("Given a slow answer for another tech, then it never shows under the one picked", async () => {
    await open();
    const dani = texts(keptCard()).includes("$4,047");
    api.answers.getOwnerInsights = never;

    await goTo(page(MIKE, "2026-12"));

    expect(dani).toBe(true);
    expect(shown()).toContain("Calculating revenue…");
    expect(shown()).not.toContain("$4,047");
    expect(shown()).not.toContain("Dani");
  });

  it("Given any insights screen, then no time on job and no pay per hour shows: one tech", async () => {
    await open();

    expect(topic(SAME)).toBeDefined();
    expect(shown()).not.toMatch(/time on (the )?job|(per|an|a) hour|\/ ?h(ou)?r\b|minutes/i);
  });
});

describe("one tech: permissions", () => {
  it('Given no `analytics.view_all`, then both pages show "No access to insights" and ask nothing', async () => {
    signIn({ [A]: ["job.view_all", "balance.view_all", "team.manage"] });

    await open();
    const tech = shown();
    freshPage();
    await open("/insights");

    expect(tech).toContain("No access to insights");
    expect(shown()).toContain("No access to insights");
    expect(api.sent).toEqual([]);
  });

  it("Given a 403 on a reload, then no held number shows: one tech", async () => {
    await open();
    const held = texts(keptCard()).includes("$4,047");
    const couldExport = isOn("Export to Excel");
    api.answers.getOwnerInsights = () => failed("permission_denied");

    await reload();

    expect(held).toBe(true);
    for (const old of ["$4,047", "$7,135", "Lockout", "$310.00"]) {
      expect(shown()).not.toContain(old);
    }
    // The export would be of the month that may no longer be seen.
    expect(couldExport).toBe(true);
    expect(isOn("Export to Excel")).toBe(false);
  });

  it("Given a 403 and then a 500, then no held number or phone shows: one tech", async () => {
    signIn({ [A]: EVERYTHING });
    phoneIs(PHONE);
    await open();
    const held = document.body.innerHTML;
    for (const code of ["permission_denied", "internal"]) {
      for (const id of ["getOwnerInsights", "listMembers", "listBalances"]) {
        api.answers[id] = () => failed(code);
      }
      await reload();
    }

    expect(held).toContain("$4,047");
    expect(held).toContain(PHONE);
    expect(shown()).not.toContain("$4,047");
    expect(document.body.innerHTML).not.toContain(PHONE);
  });

  // Was "stay held": a removed member gets the same `not_found` as a tech who is not there, and what
  // stayed held came back after a 500. The refusal can't tell the two apart, so nothing stays.
  it("Given a tech who is not found, or a member who was removed, then a later 500 shows no held month of Insights or of another tech", async () => {
    const pages = ["/insights", `/insights/techs/${DANI}?month=2026-11`];
    await open("/insights");
    const before = [topic(MONEY) !== undefined];
    await goTo(pages[1] as string);
    before.push(topic(WHERE) !== undefined);
    await goTo(`/insights/techs/${MIKE}`);
    api.answers.getOwnerInsights = () => failed("internal");
    const after: unknown[] = [];

    for (const at of pages) {
      await goTo(at);
      after.push([
        topic(MONEY) ?? topic(WHERE),
        shown().includes("Reports couldn't load"),
        title(),
      ]);
    }

    expect(before).toEqual([true, true]);
    expect(after).toEqual([
      [undefined, true, "Insights"],
      [undefined, true, "Tech"],
    ]);
  });

  it("Given a tech who is not found, then Insights is only read again and shows its numbers", async () => {
    await open("/insights");
    await goTo(`/insights/techs/${MIKE}`);
    const askedForMike = sentTo("getOwnerInsights").filter((one) => one?.techId === MIKE);
    const asked = sentTo("getOwnerInsights").length;

    await goTo("/insights");

    expect(askedForMike).toHaveLength(1);
    expect(sentTo("getOwnerInsights").length - asked).toBe(1);
    expect(topic(MONEY)).toBeDefined();
    expect(shown()).not.toContain("Couldn't refresh");
  });

  it("Given Insights is refused, then the tech's held phone and balance don't show while they are asked again", async () => {
    for (const code of ["no_business", "permission_denied", "not_found"]) {
      freshPage();
      api.answers = {};
      api.answers.getOwnerInsights = () => ok(daniValue());
      phoneIs(PHONE);
      owes(-12345);
      await open();
      const held = document.body.innerHTML;
      api.answers.getOwnerInsights = () => failed(code);
      await goTo("/insights");
      api.answers.getOwnerInsights = () => ok(daniValue());
      api.answers.listMembers = never;
      api.answers.listBalances = never;

      await goTo(page(DANI, "2026-12"));

      expect(held, code).toContain(PHONE);
      expect(held, code).toContain("123.45");
      expect(title(), code).toBe("Dani");
      expect(document.body.innerHTML, code).not.toContain(PHONE);
      expect(shown(), code).not.toContain("123.45");
    }
  });

  it("Given one business is refused, then what is held of another business stays", async () => {
    await open("/insights");
    const before = topic(MONEY) !== undefined;
    api.answers.getOwnerInsights = () => failed("no_business");
    await changeBusinesses({ [B]: EVERYTHING });
    const refused = topic(MONEY);
    api.answers.getOwnerInsights = () => failed("internal");

    await changeBusinesses({ [A]: EVERYTHING });

    expect(before).toBe(true);
    expect(refused).toBeUndefined();
    expect(banner("Couldn't refresh")).toBeDefined();
    expect(topic(MONEY)).toBeDefined();
  });

  it("Given no `export.run`, then no export button on both pages", async () => {
    await open();
    const owner = button("Export to Excel");
    signIn({ [A]: ["analytics.view_all", "job.view_all"] });
    freshPage();
    await open();
    const tech = [title(), button("Export to Excel")];
    freshPage();

    await open("/insights");

    expect(owner).toBeDefined();
    expect(tech).toEqual(["Dani", undefined]);
    expect(number("Charged")).toBeDefined();
    expect(button("Export to Excel")).toBeUndefined();
  });

  it("Given the business changes, then no number, tech or export banner of the first shows, and a tech page goes to Insights", async () => {
    await open();
    await press(button("Export to Excel"));
    const before = [title(), shown().includes("Downloaded 142 jobs")];
    api.answers.getOwnerInsights = never;

    await changeBusinesses({ [B]: EVERYTHING });

    expect(before).toEqual(["Dani", true]);
    expect(url()).toBe("/insights");
    for (const old of ["Dani", "$4,047", "Downloaded"]) expect(shown()).not.toContain(old);
    const ofB = sentTo("getOwnerInsights").filter((one) => one?.businessId === B);
    expect(ofB).toContainEqual({ businessId: B });
    expect(ofB.every((one) => one?.techId === undefined)).toBe(true);
  });
});
