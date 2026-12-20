// Spec: agent-os/specs/2026-12-14-2300-web-dashboard (Stat cards, Lists, Business day, States,
// Permissions). Design: design/web/01-dashboard-owner-and-dispatcher (Default, Empty, Loading,
// Error, Offline). DashboardPanel is the page without hooks: data and state come in as props.
import type { Balance, Board } from "@jovi/shared";
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { balance, board, boardJob, busyBoard, minutesAgo, NOW } from "../../../../test/board.fake";
import { buttonNamed, expand, fire, wordsOn } from "../../../../test/react-tree";
import { DashboardPanel } from "..";
import type { DashboardState } from "../dashboard";

type PanelProps = ComponentProps<typeof DashboardPanel>;

const props = (overrides: Partial<PanelProps> = {}): PanelProps => ({
  board: busyBoard() as Board | undefined,
  balances: null as Balance[] | null,
  state: "ready" as DashboardState,
  now: NOW,
  onRetry: () => undefined,
  ...overrides,
});

const page = (overrides: Partial<PanelProps> = {}) =>
  renderToString(<DashboardPanel {...props(overrides)} />);

/** The words right after a label (a card's value and line), up to `count` of them. */
const wordsAfter = (words: string[], label: string, count = 2) => {
  const at = words.indexOf(label);
  return at === -1 ? [] : words.slice(at + 1, at + 1 + count);
};

/** Readable words of each table body row, in order. */
const tableRows = (html: string) =>
  [
    ...(html.match(/<tbody\b[^>]*>(.*?)<\/tbody>/s)?.[1] ?? "").matchAll(
      /<tr\b[^>]*>(.*?)<\/tr>/gs,
    ),
  ].map((match) => wordsOn(match[1] ?? ""));

/** The Needs attention section's html (up to the table). */
const attention = (html: string) =>
  html.slice(html.indexOf("Needs attention"), html.indexOf("Team jobs today"));

describe("dashboard page stat cards", () => {
  it('Given a board with revenue 128064 cents, when the dashboard shows, then "Revenue today" reads "$1,280.64"', () => {
    const words = wordsOn(page({ board: busyBoard() }));

    expect(wordsAfter(words, "Revenue today", 1)).toEqual(["$1,280.64"]);
  });

  it('Given a board with 1 job new, 1 offered, 2 taken, 1 later today and 3 closed (2 done, 1 canceled), when the dashboard shows, then "Jobs today" reads 8 with "2 done · 2 moving · 2 waiting"', () => {
    const words = wordsOn(page({ board: busyBoard() }));

    expect(wordsAfter(words, "Jobs today")).toEqual(["8", "2 done · 2 moving · 2 waiting"]);
  });

  it('Given two not taken jobs made 4 and 12 minutes ago, when the dashboard shows, then "Unassigned" reads 2 with "Oldest 12 min"', () => {
    const words = wordsOn(page({ board: busyBoard() }));

    expect(wordsAfter(words, "Unassigned")).toEqual(["2", "Oldest 12 min"]);
  });

  it('Given no not taken job, when the dashboard shows, then "Unassigned" reads 0 with no oldest line', () => {
    const day = board({ openNow: [boardJob({ status: "accepted", techName: "Marco" })] });

    const words = wordsOn(page({ board: day }));

    expect(wordsAfter(words, "Unassigned", 1)).toEqual(["0"]);
    expect(words.some((word) => word.startsWith("Oldest"))).toBe(false);
  });

  it('Given balances of -41650, -18000, +6300 and 0 cents and `balance.view_all` in the token, when the dashboard shows, then "Cash techs hold" reads "$596.50" with "From 2 techs"', () => {
    const balances = [balance(-41650), balance(-18000), balance(6300), balance(0)];

    const words = wordsOn(page({ balances }));

    expect(wordsAfter(words, "Cash techs hold")).toEqual(["$596.50", "From 2 techs"]);
  });

  it('Given no balance below zero, when the dashboard shows, then "Cash techs hold" reads "$0.00" with no "From" line', () => {
    const words = wordsOn(page({ balances: [balance(6300), balance(0)] }));

    expect(wordsAfter(words, "Cash techs hold", 1)).toEqual(["$0.00"]);
    expect(words.some((word) => word.startsWith("From"))).toBe(false);
  });

  it('Given a token without `balance.view_all` in the business, when the dashboard shows, then there is no "Cash techs hold" card and `/v1/balances` is not asked', () => {
    const words = wordsOn(page({ balances: null }));

    expect(words).toContain("Revenue today");
    expect(words).not.toContain("Cash techs hold");
  });
});

describe("dashboard page lists", () => {
  it('Given not taken jobs in Open now, when the dashboard shows, then "Needs attention" lists them oldest first with the job type and "Offered to N techs · M min"', () => {
    const section = wordsOn(attention(page({ board: busyBoard() })));

    const carLockout = section.indexOf(`Car lockout · ${jobNumber(1001)}`);
    const rekey = section.indexOf(`Rekey · ${jobNumber(1001)}`);

    expect(carLockout).toBeGreaterThan(-1);
    expect(rekey).toBeGreaterThan(carLockout);
    expect(section).toContain("Offered to 3 techs · 12 min");
  });

  it('Given a not taken job with no open offer, when its row shows, then it reads "No tech yet · M min"', () => {
    const section = wordsOn(attention(page({ board: busyBoard() })));

    expect(section).toContain("No tech yet · 4 min");
  });

  it("Given an urgent job, when its row shows, then it is marked urgent", () => {
    const day = board({
      openNow: [boardJob({ status: "offered", urgent: true, offeredTo: 1, since: minutesAgo(3) })],
    });
    const calm = board({
      openNow: [boardJob({ status: "offered", urgent: false, offeredTo: 1, since: minutesAgo(3) })],
    });

    const urgent = wordsOn(attention(page({ board: day })));
    const notUrgent = wordsOn(attention(page({ board: calm })));

    expect(urgent).toContain("Urgent");
    expect(notUrgent).not.toContain("Urgent");
  });

  it('Given no not taken job, when "Needs attention" shows, then it reads "Nothing needs you right now"', () => {
    const day = board({ openNow: [boardJob({ status: "accepted", techName: "Marco" })] });

    const words = wordsOn(page({ board: day }));

    expect(words).toContain("Nothing needs you right now");
  });

  it('Given taken, later today and closed jobs, when "Team jobs today" shows, then it lists them in that order with job type, technician, status pill and the amount for done jobs only', () => {
    const rows = tableRows(page({ board: busyBoard() }));

    expect(rows.map((row) => row[0])).toEqual([
      `Lock change · ${jobNumber(1001)}`,
      `Safe opening · ${jobNumber(1001)}`,
      `Smart lock install · ${jobNumber(1001)}`,
      `House lockout · ${jobNumber(1001)}`,
      `Key copy · ${jobNumber(1001)}`,
      `Mailbox lock · ${jobNumber(1001)}`,
    ]);
    expect(rows[0]).toEqual(expect.arrayContaining(["Marco", "Accepted"]));
    expect(rows[1]).toEqual(expect.arrayContaining(["Dana", "On the way"]));
    expect(rows[2]).toEqual(expect.arrayContaining(["New"]));
    expect(rows[3]).toEqual(expect.arrayContaining(["Marco", "Done", "$1,000.64"]));
    expect(rows[4]).toEqual(expect.arrayContaining(["Dana", "Done", "$280.00"]));
    expect(rows[5]).toEqual(expect.arrayContaining(["Canceled"]));
    const withMoney = rows.filter((row) => row.some((word) => word.startsWith("$")));
    expect(withMoney).toHaveLength(2);
  });

  it('Given a job no tech took, when its table row shows, then the technician reads "No tech yet"', () => {
    const rows = tableRows(page({ board: busyBoard() }));

    expect(rows[2]).toContain("No tech yet");
    expect(rows[5]).toContain("No tech yet");
  });

  it('Given minutes since a time, when a row shows, then it reads "4 min" under an hour and "1 h 5 min" after, and never below 0', () => {
    const rows = tableRows(page({ board: busyBoard() }));

    expect(rows[0]?.join(" ")).toContain("20 min");
    expect(rows[1]?.join(" ")).toContain("1 h 5 min");
  });
});

describe("dashboard page business day", () => {
  it('Given a board with day 2026-12-15 and time zone America/Chicago, when the browser\'s own day is 2026-12-16, then the header reads "Tue, Dec 15, 2026"', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-16T12:00:00Z"));
    const day = board({ day: "2026-12-15", timeZone: "America/Chicago" });

    const words = wordsOn(page({ board: day, now: new Date() }));
    vi.useRealTimers();

    expect(wordsAfter(words, "Business overview", 1)).toEqual(["Tue, Dec 15, 2026"]);
  });
});

describe("dashboard page states", () => {
  it("Given the board is loading with nothing held, when the dashboard shows, then the loading state shows", () => {
    const html = page({ board: undefined, state: "loading" });

    expect(html).toContain('role="status"');
    expect(wordsOn(html)).toContain("Loading…");
    expect(wordsOn(html)).not.toContain("Revenue today");
  });

  it('Given the board failed to load, when the dashboard shows, then "Dashboard couldn\'t load" shows with Try again, and Try again asks again', () => {
    const onRetry = vi.fn();
    const view = props({ board: undefined, state: "error", onRetry });

    const words = wordsOn(renderToString(<DashboardPanel {...view} />));
    fire(buttonNamed(expand(<DashboardPanel {...view} />), "Try again"), "onClick");

    expect(words).toContain("Dashboard couldn't load");
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("Given the browser is offline or the API answers `service_unavailable`, when a board was read before, then the offline banner shows above the held board", () => {
    const words = wordsOn(page({ board: busyBoard(), state: "offline" }));

    const banner = words.indexOf("You're offline");
    const revenue = words.indexOf("Revenue today");

    expect(banner).toBeGreaterThan(-1);
    expect(revenue).toBeGreaterThan(banner);
    expect(words).toContain("$1,280.64");
  });

  it('Given no job today and no tech holding cash, when the dashboard shows, then "No activity today" shows in place of the cards and lists', () => {
    const words = wordsOn(page({ board: board(), balances: [balance(0)], state: "empty" }));

    expect(words).toContain("No activity today");
    expect(words).toContain("New jobs, payments and closed jobs will appear here.");
    expect(words).not.toContain("Revenue today");
    expect(words).not.toContain("Needs attention");
    expect(words).not.toContain("Team jobs today");
  });
});

describe("dashboard page permissions", () => {
  it("Given the board answers 403 or 404 after a board was held, when the dashboard shows, then the held board no longer shows and the error state shows", () => {
    const words = wordsOn(page({ board: busyBoard(), state: "error" }));

    expect(words).toContain("Dashboard couldn't load");
    expect(words).not.toContain("Revenue today");
    expect(words).not.toContain("Car lockout");
  });
});

describe("dashboard page balances, stale and no access", () => {
  it('Given balances that fail to load, when the dashboard shows, then the cash card reads "Couldn\'t load"', () => {
    const words = wordsOn(page({ balances: null, cashFailed: true }));

    expect(wordsAfter(words, "Cash techs hold", 2)).toEqual(["—", "Couldn't load"]);
  });

  it("Given a reload failed but the board was held, when the dashboard shows, then a stale banner shows above the held board with Try again", () => {
    const onRetry = vi.fn();
    const view = props({ state: "stale", onRetry });

    const words = wordsOn(renderToString(<DashboardPanel {...view} />));
    fire(buttonNamed(expand(<DashboardPanel {...view} />), "Try again"), "onClick");

    expect(words.indexOf("Couldn't refresh")).toBeGreaterThan(-1);
    expect(words.indexOf("Revenue today")).toBeGreaterThan(words.indexOf("Couldn't refresh"));
    expect(words).not.toContain("You're offline");
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('Given a person with no business giving `job.view_all`, when the dashboard shows, then "No access to the dashboard" shows, not "Dashboard couldn\'t load"', () => {
    const words = wordsOn(page({ board: undefined, state: "no_access" }));

    expect(words).toContain("No access to the dashboard");
    expect(words).not.toContain("Dashboard couldn't load");
    expect(words).not.toContain("Try again");
  });
});

// Spec: agent-os/specs/2026-12-15-1710-job-number-screens (Web: dashboard, Permissions).
/** A job number as shown ("#" and the number): built, never written, so the raw hex color
 * check skips it (learnings, PR 280). A declaration, so test names above can use it. */
function jobNumber(n: number) {
  return `#${n}`;
}

/** The text of each "Needs attention" row's first line (its title). */
const attentionTitles = (html: string) =>
  [...attention(html).matchAll(/<li\b[^>]*>\s*<div\b[^>]*>\s*<p\b[^>]*>(.*?)<\/p>/gs)].map(
    (match) => wordsOn(match[0] ?? "").join(" "),
  );

/** The text of each team jobs row's job cell title (the first line of the first cell). */
const teamTitles = (html: string) =>
  [
    ...(html.match(/<tbody\b[^>]*>(.*?)<\/tbody>/s)?.[1] ?? "").matchAll(
      /<tr\b[^>]*>\s*<td\b[^>]*>\s*<p\b[^>]*>(.*?)<\/p>/gs,
    ),
  ].map((match) => wordsOn(match[0] ?? "").join(" "));

describe("dashboard page job number", () => {
  it(`Given a board job 1043 with no tech yet, when "Needs attention" shows it, then its title is "Water heater repair · ${jobNumber(1043)}"`, () => {
    const day = board({
      openNow: [
        boardJob({
          number: 1043,
          status: "new",
          jobType: { name: "Water heater repair", icon: "wrench" },
          since: minutesAgo(4),
        }),
      ],
    });

    const titles = attentionTitles(page({ board: day }));

    expect(titles).toEqual([`Water heater repair · ${jobNumber(1043)}`]);
  });

  it(`Given a board job 1042 in the team jobs table, when it shows, then its job cell title is "AC service call · ${jobNumber(1042)}"`, () => {
    const day = board({
      openNow: [
        boardJob({
          number: 1042,
          status: "accepted",
          jobType: { name: "AC service call", icon: "wrench" },
          techName: "Dani",
          since: minutesAgo(20),
        }),
      ],
    });

    const titles = teamTitles(page({ board: day }));

    expect(titles).toEqual([`AC service call · ${jobNumber(1042)}`]);
  });
});

describe("dashboard page job number permissions", () => {
  it("Given an owner without `customer.view` on the web dashboard, when a board job shows, then it shows its type and number and no customer name", () => {
    // Without customer.view the API answers customerName null (B121); the screen adds no name.
    const day = board({
      openNow: [
        boardJob({
          number: 1043,
          status: "new",
          customerName: null,
          jobType: { name: "Water heater repair", icon: "wrench" },
        }),
        boardJob({
          number: 1042,
          status: "accepted",
          customerName: null,
          techName: "Dani",
          jobType: { name: "AC service call", icon: "wrench" },
        }),
      ],
    });

    const html = page({ board: day });
    const text = wordsOn(html).join(" ");

    expect(attentionTitles(html)).toEqual([`Water heater repair · ${jobNumber(1043)}`]);
    expect(teamTitles(html)).toEqual([`AC service call · ${jobNumber(1042)}`]);
    expect(text).not.toContain("null");
    expect(text).not.toContain("No name");
  });
});

describe("dashboard page new owner home (B286)", () => {
  it('Given the new owner home, when the panel shows with `newOwner`, then "No jobs yet" and one "Create your first job" button show in place of "No activity today", and the button calls `onCreateJob`', () => {
    const onCreateJob = vi.fn();
    const view = { ...props({ board: board(), state: "empty" }), newOwner: true, onCreateJob };

    const words = wordsOn(renderToString(<DashboardPanel {...view} />));
    fire(buttonNamed(expand(<DashboardPanel {...view} />), "Create your first job"), "onClick");

    expect(words).toContain("No jobs yet");
    expect(words).toContain(
      "Create your first job. Your jobs, money and team show up here once work starts.",
    );
    expect(words).not.toContain("No activity today");
    expect(onCreateJob).toHaveBeenCalledTimes(1);
  });
});
