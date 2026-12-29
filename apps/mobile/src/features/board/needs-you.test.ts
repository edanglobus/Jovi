// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352, "Needs you"). The API picks and orders
// the rows; this only words them.
//
// Assumed door (`./needs-you`): needsYouCard(board, { now, businessId, businesses, me }) gives
//   { count, rows, more } or null with nothing: `more` is the last line or null
//   row: { title, line, tone, button, job }; `job`: whose Job actions a tap opens, or null
//   button: null or { label, name, url } (the phone's app) or { label, name, href } (a page);
//   `name` is read aloud
import type { TodayItem } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  A,
  at,
  B,
  board,
  CARLOS,
  DANI,
  james,
  job,
  kevins,
  MIKE_PHONE,
  roles,
  viewOf,
  without,
} from "../../../test/board.fake";
import { pastJobRoute } from "../past-job";

// Loaded per test, so each test fails on its own while the module is missing.
const load = () => import("./needs-you");

const late: TodayItem = {
  reason: "late",
  job: james,
  lateSince: at("09:00"),
  techPhone: MIKE_PHONE,
};
const noTech: TodayItem = { reason: "no_tech", job: kevins };
const notClosed: TodayItem = {
  reason: "not_closed",
  job: job("d1", { status: "arrived", techName: "Mike" }),
  jobs: 2,
  sinceDay: "2026-12-21",
  techName: "Mike",
};
const question: TodayItem = {
  reason: "question",
  job: job("d2", { status: "done", amountCents: 18000 }),
  techName: "Dani",
  askedAt: at("08:30"),
};
const balance: TodayItem = {
  reason: "balance",
  techId: DANI,
  techName: "Dani",
  balanceCents: -31000,
  jobs: 6,
  settledAt: "2026-12-18T23:00:00.000Z",
};

async function cardOf(needsYou: TodayItem[], businesses = roles(), count = needsYou.length) {
  const { needsYouCard } = await load();
  const card = needsYouCard(board({ needsYou, needsYouCount: count }), viewOf(businesses));
  if (!card) throw new Error("no card");
  return card;
}
async function rowOf(item: TodayItem, businesses = roles()) {
  const card = await cardOf([item], businesses);
  const row = card.rows[0];
  if (!row) throw new Error("no row");
  return row;
}

describe("Needs you", () => {
  it("Given jobs not closed, a question and a balance, then each shows once, in the API's order, with one button; a late job and one with no tech are at their step of the day instead", async () => {
    const card = await cardOf([late, noTech, notClosed, question, balance]);

    const shown = card.rows.map((row) => [row.title, row.line, row.tone, row.button?.label]);

    expect(shown).toEqual([
      ["2 jobs not closed", "From yesterday, Mike", "neutral", "Review"],
      ["Dani has a question", "Sarah Miller, Lockout", "neutral", "Review"],
      ["Dani owes $310.00", "6 jobs since Fri, Dec 18", "neutral", "Settle up"],
    ]);
    expect(card.count).toBe(3);
  });

  it('Given 2 jobs not closed since yesterday, all Mike\'s, then the row reads "2 jobs not closed", "From yesterday, Mike", and Review opens Jobs; from two techs, no name', async () => {
    const mikes = await rowOf(notClosed);
    const two = await rowOf({ ...notClosed, techName: null });

    expect(mikes).toMatchObject({
      title: "2 jobs not closed",
      line: "From yesterday, Mike",
      button: { label: "Review", href: "/jobs" },
    });
    expect(two.line).toBe("From yesterday");
  });

  it("Given two boards, when Review of the business that Jobs does not show is pressed, then Job actions opens there, never the other business's jobs", async () => {
    // Jobs shows the first business only.
    const isSecond = { "0-first": roles()[A], [A]: roles()[A] } as ReturnType<typeof roles>;
    const mayNothing = { ...isSecond, [A]: ["job.view_all"] } as ReturnType<typeof roles>;
    const isFirst = { ...roles(), [B]: roles()[A] } as ReturnType<typeof roles>;

    const second = await rowOf(notClosed, isSecond);
    const nothing = await rowOf(notClosed, mayNothing);
    const first = await rowOf(notClosed, isFirst);

    expect(second.button).toEqual({
      label: "Review",
      name: "Review: 2 jobs not closed",
      job: notClosed.job,
    });
    expect(nothing.button).toBeNull();
    expect(first.button).toMatchObject({ href: "/jobs" });
  });

  it("Given a question, when Review is pressed, then that past job opens", async () => {
    const row = await rowOf(question);

    expect(row.button).toMatchObject({ label: "Review", href: pastJobRoute(question.job.id, A) });
  });

  it('Given a balance below zero, then "Dani owes $310.00"; above, "You owe Dani $310.00"; the line says "6 jobs since Fri, Dec 18", or "6 jobs" before the first settle-up', async () => {
    const owes = await rowOf(balance);
    const owed = await rowOf({ ...balance, balanceCents: 31000, settledAt: null });

    expect([owes.title, owes.line]).toEqual(["Dani owes $310.00", "6 jobs since Fri, Dec 18"]);
    expect([owed.title, owed.line]).toEqual(["You owe Dani $310.00", "6 jobs"]);
  });

  it("Given a balance, when Settle up is pressed, then that tech's balance screen opens and nothing is sent", async () => {
    const { button } = await rowOf(balance);

    // A link and its words only: the button has nothing it could send.
    expect(button).toEqual({
      label: "Settle up",
      name: expect.any(String),
      href: `/balances/${A}/${DANI}`,
    });
  });

  it("Given two rows with the same button, then a screen reader hears each with its row's title", async () => {
    const second: TodayItem = { ...balance, techId: CARLOS, techName: "Carlos" };

    const card = await cardOf([balance, second]);

    expect(card.rows.map((row) => row.button?.label)).toEqual(["Settle up", "Settle up"]);
    for (const row of card.rows) {
      expect(row.button?.name).toContain("Settle up");
      expect(row.button?.name).toContain(row.title);
    }
  });

  it("Given nothing waits beside the day's jobs, then there is no card", async () => {
    const { needsYouCard } = await load();
    const needsYou = [late, noTech];

    expect(needsYouCard(board(), viewOf())).toBeNull();
    expect(needsYouCard(board({ needsYou }), viewOf())).toBeNull();
  });

  it("Given needsYouCount 53 and 50 rows, then the count is 53 and a last line says 3 more", async () => {
    const rows = Array.from({ length: 50 }, (_, index) => ({ ...balance, techId: `t-${index}` }));

    const card = await cardOf(rows, roles(), 53);

    expect(card.rows).toHaveLength(50);
    expect(String(card.count)).toBe("53");
    expect(card.more).toMatch(/\b3 more\b/);
  });

  it("Given 50 jobs with no tech and 3 rows the API doesn't list, then the card still says there are 3 more", async () => {
    const card = await cardOf([noTech], roles(), 4);

    expect(card).toMatchObject({ rows: [], count: 3, more: "3 more" });
  });
});

// Spec: agent-os/specs/2026-12-26-0615-phone-unpaid (B590's phone half).
describe("jobs not paid", () => {
  const waiting = { invoices: 2, totalCents: 81500 };
  const cardWith = async (parts: Parameters<typeof board>[0], businesses = roles()) => {
    const { needsYouCard } = await load();
    return needsYouCard(board(parts), viewOf(businesses));
  };

  it("Given 2 waiting invoices of $815.00, then the row says so, in gray, and its Review opens Jobs with Unpaid on; one says 1 job not paid", async () => {
    const two = await cardWith({ unpaid: waiting });
    const one = await cardWith({ unpaid: { invoices: 1, totalCents: 10284 } });

    expect(two?.rows).toEqual([
      {
        id: "unpaid",
        title: "2 jobs not paid",
        line: "$815, for over a week",
        tone: "neutral",
        job: null,
        href: null,
        button: {
          label: "Review",
          name: "Review: 2 jobs not paid",
          href: { pathname: "/jobs", params: { view: "unpaid" } },
        },
      },
    ]);
    expect(one?.rows[0]).toMatchObject({
      title: "1 job not paid",
      line: "$102.84, for over a week",
    });
  });

  it("Given other rows too, then it is the last one, the count adds it, and 3 more counts only the API's rows", async () => {
    const card = await cardWith({ needsYou: [late, balance], needsYouCount: 5, unpaid: waiting });

    expect(card?.rows.at(-1)?.id).toBe("unpaid");
    expect([card?.rows.length, card?.count]).toEqual([2, 5]);
    expect(card?.more).toBe("3 more");
  });

  it("Given `unpaid` is null, then there is no such row; given nothing else, the row shows", async () => {
    const none = await cardWith({});
    const only = await cardWith({ unpaid: waiting });

    expect(none).toBeNull();
    expect(only).toMatchObject({ count: 1 });
  });

  // Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
  it("Given only jobs with no price yet, then it says no money", async () => {
    const card = await cardWith({ unpaid: { invoices: 1, totalCents: 0 } });
    expect(card?.rows[0]).toMatchObject({ title: "1 job not paid", line: "For over a week" });
  });

  it("Given a business that Jobs doesn't show, then its row has no Review", async () => {
    const isSecond = { "0-first": roles()[A], [A]: roles()[A] } as ReturnType<typeof roles>;

    const card = await cardWith({ unpaid: waiting }, isSecond);

    expect(card?.rows[0]).toMatchObject({ title: "2 jobs not paid", button: null });
  });
});

describe("permissions", () => {
  it("Given no settlement.manage or job.cancel in that business, then no Settle up and no Cancel job", async () => {
    const { jobActions } = await import("./job-actions");
    const { me } = viewOf();
    const settle = await rowOf(balance, without("settlement.manage"));

    const sheet = jobActions(james, A, without("job.cancel"), me);

    expect(settle.button).toBeNull();
    expect(sheet).toMatchObject({ cancel: null, open: { title: "Open the job" } });
  });
});

describe("a tap on a row", () => {
  it("Given jobs not closed, when tapped, then Job actions opens; a person who may do neither there gets no tap", async () => {
    const old = await rowOf(notClosed);
    const mayNot = await rowOf(notClosed, without("job.cancel", "team.manage"));

    expect(old.job).toEqual(notClosed.job);
    expect(mayNot.job).toBeNull();
  });
});
