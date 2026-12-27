// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352, "Needs you"). The API picks and orders
// the rows; this only words them.
//
// Assumed door (`./needs-you`): needsYouCard(board, { now, businessId, businesses, me }) gives
//   { count, rows, more, empty }: `more` is the last line or null, `empty` the words with no rows or null
//   row: { title, line, tone, button, job }; `job`: whose Job actions a tap opens, or null
//   button: null or { label, name, url } (the phone's app) or { label, name, href } (a page);
//   `name` is read aloud
import type { BoardJob, TodayItem } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { pastJobRoute } from "../past-job";
import { whoTakesItRoute } from "../who-takes-it";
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
  sarahs,
  viewOf,
  without,
} from "./fake-board";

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
  return needsYouCard(board({ needsYou, needsYouCount: count }), viewOf(businesses));
}
async function rowOf(item: TodayItem, businesses = roles()) {
  const card = await cardOf([item], businesses);
  const row = card.rows[0];
  if (!row) throw new Error("no row");
  return row;
}
const noTechLine = async (parts: Partial<BoardJob>) =>
  (await rowOf({ reason: "no_tech", job: { ...kevins, ...parts } })).line;

describe("Needs you", () => {
  it("Given a job with no tech, a late tech, jobs not closed, a question and a balance, then each shows once, in the API's order, with the title, line and one button of shape.md", async () => {
    const card = await cardOf([late, noTech, notClosed, question, balance]);

    const shown = card.rows.map((row) => [row.title, row.line, row.tone, row.button?.label]);

    expect(shown).toEqual([
      ["James Carter, Rekey", "Mike is 41 min late", "error", "Call Mike"],
      ["Kevin Brooks, Car key", "3:00 PM, not sent to anyone yet", "warning", "Assign"],
      ["2 jobs not closed", "From yesterday, Mike", "neutral", "Review"],
      ["Dani has a question", "Sarah Miller, Lockout", "neutral", "Review"],
      ["Dani owes $310.00", "6 jobs since Fri, Dec 18", "neutral", "Settle up"],
    ]);
  });

  it('Given a late job, then the line says "Mike is 41 min late"; on the way before its start, how long on the way and not late', async () => {
    const onTheWay: TodayItem = {
      reason: "late",
      job: { ...sarahs, scheduledAt: at("10:30") },
      lateSince: at("08:36"),
      techPhone: null,
    };

    const lines = [(await rowOf(late)).line, (await rowOf(onTheWay)).line];

    expect(lines).toEqual(["Mike is 41 min late", "Dani, on the way for 1 h 5 min"]);
  });

  it("Given a late job, when Call Mike is pressed, then the phone's own app opens; with no phone there is no button", async () => {
    const withPhone = await rowOf(late);
    const noPhone = await rowOf({ ...late, techPhone: null });

    expect(withPhone.button).toMatchObject({ label: "Call Mike", url: `tel:${MIKE_PHONE}` });
    expect(noPhone.button).toBeNull();
  });

  it("Given a no tech job of today, then its line has the time; of another day, the day too; with no set time, how long it waits", async () => {
    const lines = [
      await noTechLine({}),
      await noTechLine({ scheduledAt: at("15:00", "2026-12-21") }),
      await noTechLine({ scheduledAt: null, since: at("09:29") }),
    ];

    expect(lines[0]).toBe("3:00 PM, not sent to anyone yet");
    expect(lines[1]).toBe("Dec 21, 3:00 PM, not sent to anyone yet");
    expect(lines[2]).toMatch(/12 min\b.*not sent to anyone yet/);
  });

  it("Given a no tech job that is urgent, sent to nobody, offered to 2 techs or passed by all, then its line says so", async () => {
    const lines = [
      await noTechLine({ urgent: true }),
      await noTechLine({ status: "offered", offeredTo: 2 }),
      await noTechLine({ status: "offered", offeredTo: 1 }),
      await noTechLine({ status: "offered", offeredTo: 0 }),
    ];

    expect(lines).toEqual([
      "3:00 PM, not sent to anyone yet, urgent",
      "3:00 PM, no tech yet, offered to 2 techs",
      "3:00 PM, no tech yet, offered to 1 tech",
      "3:00 PM, no tech yet",
    ]);
  });

  it('Given a no tech job, when Assign is pressed, then "Who should take it?" opens for it', async () => {
    const row = await rowOf(noTech);

    expect(row.button).toMatchObject({
      label: "Assign",
      href: whoTakesItRoute(kevins, A, roles()),
    });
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

  it('Given no rows, then the card says "You\'re all caught up" and there is no button', async () => {
    const card = await cardOf([]);

    expect(card).toMatchObject({ rows: [], more: null, empty: "You're all caught up" });
  });

  it("Given needsYouCount 53 and 50 rows, then the count is 53 and a last line says 3 more", async () => {
    const rows = Array.from({ length: 50 }, (_, index) => ({
      ...noTech,
      job: { ...kevins, id: `job-${index}` },
    }));

    const card = await cardOf(rows, roles(), 53);

    expect(card.rows).toHaveLength(50);
    expect(String(card.count)).toBe("53");
    expect(card.more).toMatch(/\b3 more\b/);
  });
});

// Spec: agent-os/specs/2026-12-26-0615-phone-unpaid (B590's phone half).
describe("unpaid invoices", () => {
  const waiting = { invoices: 2, totalCents: 81500 };
  const cardWith = async (parts: Parameters<typeof board>[0], businesses = roles()) => {
    const { needsYouCard } = await load();
    return needsYouCard(board(parts), viewOf(businesses));
  };

  it("Given 2 waiting invoices of $815.00, then the row says so, in gray, and its Review opens Jobs with Unpaid on; one says 1 unpaid invoice", async () => {
    const two = await cardWith({ unpaid: waiting });
    const one = await cardWith({ unpaid: { invoices: 1, totalCents: 10284 } });

    expect(two.rows).toEqual([
      {
        id: "unpaid",
        title: "2 unpaid invoices",
        line: "$815, sent over a week ago",
        tone: "neutral",
        job: null,
        href: null,
        button: {
          label: "Review",
          name: "Review: 2 unpaid invoices",
          href: { pathname: "/jobs", params: { view: "unpaid" } },
        },
      },
    ]);
    expect(one.rows[0]).toMatchObject({
      title: "1 unpaid invoice",
      line: "$102.84, sent over a week ago",
    });
  });

  it("Given other rows too, then it is the last one, the count adds it, and 3 more counts only the API's rows", async () => {
    const card = await cardWith({ needsYou: [late, balance], needsYouCount: 5, unpaid: waiting });

    expect(card.rows.at(-1)?.id).toBe("unpaid");
    expect([card.rows.length, card.count]).toEqual([3, 6]);
    expect(card.more).toBe("3 more");
  });

  it("Given `unpaid` is null, then there is no such row; given nothing else, the row shows and not caught up", async () => {
    const none = await cardWith({});
    const only = await cardWith({ unpaid: waiting });

    expect(none).toMatchObject({ rows: [], count: 0, empty: "You're all caught up" });
    expect(only).toMatchObject({ count: 1, empty: null });
  });

  it("Given a business that Jobs doesn't show, then its row has no Review", async () => {
    const isSecond = { "0-first": roles()[A], [A]: roles()[A] } as ReturnType<typeof roles>;

    const card = await cardWith({ unpaid: waiting }, isSecond);

    expect(card.rows[0]).toMatchObject({ title: "2 unpaid invoices", button: null });
  });
});

describe("permissions", () => {
  it("Given no job.assign, settlement.manage or job.cancel in that business, then no Assign, no Settle up and no Cancel job", async () => {
    const { jobActions } = await import("./job-actions");
    const { me } = viewOf();
    const assign = await rowOf(noTech, without("job.assign"));
    const settle = await rowOf(balance, without("settlement.manage"));

    const sheet = jobActions(james, A, without("job.cancel"), me);

    expect(assign.button).toBeNull();
    expect(settle.button).toBeNull();
    expect(sheet).toMatchObject({ cancel: null, open: { title: "Open the job" } });
  });
});

describe("a tap on a row", () => {
  it("Given a late job or jobs not closed, when tapped, then Job actions opens; a person who may do neither there gets no tap", async () => {
    const may = await rowOf(late);
    const old = await rowOf(notClosed);
    const mayNot = await rowOf(late, without("job.cancel", "team.manage"));

    expect(may.job).toEqual(james);
    expect(old.job).toEqual(notClosed.job);
    expect(mayNot.job).toBeNull();
  });
});
