// Spec: agent-os/specs/2026-12-18-1645-web-member-actions (Drawer, Save share, Turn off, Errors).
// Design: design/web/new-team-actions-job-money-insights-and-log-in-web (Member drawer, Turn off
// tech Confirm). The drawer's words and rules in plain .ts, tested in node.
// Assumed shape of `member.ts`:
// - shareChoiceOf(member) -> { kind: "default" } | { kind: "custom", percent }
// - stepPercent(percent, delta) -> the percent moved by delta, kept in 0..100 (now in features/ui, B260)
// - pickCustom(member) -> the custom choice at the member's percent in use
// - shareChanged(member, choice) -> true when Save would change something
// - percentBody(choice) -> the techPercent to send: a number, or null for the default (features/ui, B308)
// - openJobLine(job, timeZone) -> "#10047 · AC service call · Dec 18, 4:30 PM"
// - memberErrorText(code) -> the short reason of a failed action
import type { JobListItem, JobsTableRow, TeamMember } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { percentBody, stepPercent } from "../ui";
import {
  canErase,
  eraseErrorText,
  memberErrorText,
  OPEN_JOB_STATUSES,
  openJobLine,
  pickCustom,
  shareChanged,
  shareChoiceOf,
  todayAmount,
  todayLine,
} from "./member";

const member = (parts: Partial<TeamMember> = {}): TeamMember => ({
  userId: "0193b6a0-7c00-7000-8000-000000000001",
  name: "Dani Levi",
  phone: "+13475550101",
  roleKey: "technician",
  roleName: "Technician",
  manages: false,
  takesJobs: true,
  active: true,
  techPercent: 40,
  percentInUse: 40,
  openJobs: 0,
  loginEmail: null,
  notes: null,
  ...parts,
});

const job = (parts: Partial<JobListItem> = {}): JobListItem => ({
  id: "0193b6a0-7c00-7000-8000-0000000000f1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  number: 10047,
  status: "accepted",
  urgent: false,
  jobType: { name: "AC service call", icon: "wrench" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000c1",
  customerName: "Ana Diaz",
  address: null,
  techId: "0193b6a0-7c00-7000-8000-000000000001",
  techName: "Dani Levi",
  // 4:30 PM in Chicago (UTC-6 in December).
  start: "2026-12-18T22:30:00.000Z",
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
  ...parts,
});

describe("member drawer share", () => {
  it('Given a tech at 40%, when the drawer opens, then "Custom for Dani" is picked at "40%"', () => {
    expect(shareChoiceOf(member())).toEqual({ kind: "custom", percent: 40 });
  });

  it('Given a tech who follows the default, when the drawer opens, then "Business default" is picked', () => {
    expect(shareChoiceOf(member({ techPercent: null, percentInUse: 35 }))).toEqual({
      kind: "default",
    });
  });

  it("Given the custom percent, when the owner presses plus at 100 or minus at 0, then it stays at 100 or 0, and each other press moves it by 1", () => {
    expect(stepPercent(100, 1)).toBe(100);
    expect(stepPercent(0, -1)).toBe(0);
    expect(stepPercent(40, 1)).toBe(41);
    expect(stepPercent(40, -1)).toBe(39);
  });

  it("Given the owner picks Custom from the default, when it shows, then it starts at the percent in use", () => {
    expect(pickCustom(member({ techPercent: null, percentInUse: 35 }))).toEqual({
      kind: "custom",
      percent: 35,
    });
  });
});

describe("member drawer save", () => {
  it("Given nothing changed, when the drawer shows, then Save is off", () => {
    const dani = member();

    expect(shareChanged(dani, { kind: "custom", percent: 40 })).toBe(false);
    expect(shareChanged(member({ techPercent: null }), { kind: "default" })).toBe(false);
    expect(shareChanged(dani, { kind: "custom", percent: 41 })).toBe(true);
    expect(shareChanged(dani, { kind: "default" })).toBe(true);
  });

  it("Given the owner sets 41% and presses Save, then `techPercent` 41 is sent; given Business default, then `techPercent` null is sent", () => {
    expect(percentBody({ kind: "custom", percent: 41 })).toBe(41);
    expect(percentBody({ kind: "default" })).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses (B627)
it("Given a job of today that was planned for a later day, then the tech's row says that day", () => {
  const early = { ...job(), plannedStart: "2026-12-21T16:00:00.000Z" } as JobsTableRow;

  expect(todayLine(early, "America/Chicago")).toMatch(/ · 4:30 PM · Originally Dec 21$/);
});

describe("turn off confirm", () => {
  it('Given Dani holds 2 open jobs, when the confirm opens, then the box lists each as "#10047 · AC service call · Dec 18, 4:30 PM" in the business time zone', () => {
    expect(openJobLine(job(), "America/Chicago")).toBe(
      "#10047 · AC service call · Dec 18, 4:30 PM",
    );
    expect(openJobLine(job(), "America/New_York")).toBe(
      "#10047 · AC service call · Dec 18, 5:30 PM",
    );
  });

  it("Given Dani holds open jobs, when the search is built, then it asks accepted, on the way and arrived", () => {
    expect([...OPEN_JOB_STATUSES]).toEqual(["accepted", "on_the_way", "arrived"]);
  });
});

describe("member action errors", () => {
  it('Given turn off answers 409 `protected_member`, when it lands, then it reads "This person can\'t be turned off."', () => {
    expect(memberErrorText("protected_member")).toBe("This person can't be turned off.");
  });

  it('Given an action gets no answer, when it lands, then it reads "Check your connection and try again."', () => {
    expect(memberErrorText("service_unavailable")).toBe("Check your connection and try again.");
  });

  it("Given any other failure, when it lands, then it reads that it didn't save", () => {
    expect(memberErrorText("internal_error")).toBe("That didn't save. Try again.");
  });
});

// Spec: agent-os/specs/2026-12-20-1946-web-erase-removed-tech (Erase card, Errors, Permissions).
// Assumed shape of `member.ts`:
// - canErase(member, actions) -> true when the member is turned off and actions hold team.erase
// - eraseErrorText(code, name) -> the confirm's short reason for a failed erase
describe("erase rules", () => {
  const ERASER = ["team.manage", "team.erase"] as const;

  it("Given Dani is turned off and the owner's actions for Key Pro hold team.erase, when the owner opens Dani's drawer, then an Erase personal data card shows", () => {
    const dani = member({ active: false });

    const shows = canErase(dani, ERASER);

    expect(shows).toBe(true);
  });

  it("Given Dani is turned on, when the owner opens her drawer, then no Erase card shows", () => {
    const dani = member({ active: true });

    const shows = canErase(dani, ERASER);

    expect(shows).toBe(false);
  });

  it("Given Dani is turned off and the owner's actions for Key Pro hold team.manage but not team.erase, when the drawer opens, then no Erase card shows", () => {
    const dani = member({ active: false });

    const shows = canErase(dani, ["team.manage"]);

    expect(shows).toBe(false);
  });
});

describe("erase errors", () => {
  it('Given the erase answers 409 member_has_started_job, when the confirm shows it, then it says "Dani has a job on the way or arrived. Take it back first, then erase."', () => {
    const words = eraseErrorText("member_has_started_job", "Dani");

    expect(words).toBe("Dani has a job on the way or arrived. Take it back first, then erase.");
  });

  it("Given the erase answers 409 protected_member, when the confirm shows it, then it says \"This person's data can't be erased.\"", () => {
    const words = eraseErrorText("protected_member", "Dani");

    expect(words).toBe("This person's data can't be erased.");
  });

  it('Given the erase answers service_unavailable, when the confirm shows it, then it says "Check your connection and try again."', () => {
    const words = eraseErrorText("service_unavailable", "Dani");

    expect(words).toBe("Check your connection and try again.");
  });

  it('Given the erase answers any other error, when the confirm shows it, then it says "The data wasn\'t erased. Try again."', () => {
    const words = eraseErrorText("internal_error", "Dani");

    expect(words).toBe("The data wasn't erased. Try again.");
  });
});

// B738: agent-os/specs/2026-12-26-0900-tax-on-top/b738.md
describe("the tech panel's jobs of today with tax", () => {
  const row = (parts: Partial<JobsTableRow>) => ({ ...job(), ...parts }) as JobsTableRow;
  const done = (tax: Partial<JobsTableRow>) =>
    todayAmount(row({ status: "done", amountCents: 10_000, ...tax }));

  it("W14. Given a taxed job done today, then the tech panel's row shows $108.00; an open one its quote", () => {
    const paid = done({ taxCents: 800 });
    const open = todayAmount(row({ quotedPriceCents: 13_000, taxCents: null }));

    expect(paid).toBe("$108.00");
    expect(open).toBe("$130.00");
  });

  it("W15. Given `taxCents` 0, null or left out, then the tech panel's row reads exactly as today", () => {
    const seen = [done({ taxCents: 0 }), done({ taxCents: null }), done({})];

    expect(seen).toEqual(["$100.00", "$100.00", "$100.00"]);
  });
});
