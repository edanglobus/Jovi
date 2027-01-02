// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Customers and Team on the phone", B914): the words of the
// customers list and of one customer. How the pages look is checked beside the approved pictures.
import { describe, expect, it } from "vitest";
import { customerHead, customerJobLook, customerJobs, customerLook } from "./customers-look";
import { card, item, job } from "./fake-customers";

const ZONE = "America/Chicago";
/** A Wednesday. */
const NOW = new Date("2026-12-23T18:00:00.000Z");
const at = (day: string) => `${day}T20:00:00.000Z`;

describe("the list", () => {
  it.each([
    ["2026-12-23", "Rekey, today"],
    ["2026-12-22", "Rekey, yesterday"],
    ["2026-12-24", "Rekey, tomorrow"],
    ["2026-12-28", "Rekey, on Monday"],
    ["2026-12-30", "Rekey, December 30"],
    ["2026-11-21", "Rekey, November 21"],
    ["2025-11-21", "Rekey, November 21, 2025"],
  ])("Given their last job on %s, then the line says %s", (day, line) => {
    const customer = item({ lastJob: { start: at(day), jobType: "Rekey" } });

    expect(customerLook(customer, ZONE, NOW).line).toBe(line);
  });

  it("Given a customer, then the end says what they paid so far, and nothing when they paid nothing", () => {
    expect(customerLook(item({ spentCents: 54000 }), ZONE, NOW).end).toEqual({ top: "$540" });
    expect(customerLook(item({ spentCents: 0 }), ZONE, NOW).end).toBeUndefined();
  });

  it.each([
    [18_000, { top: "$180", topColor: "late" }],
    [0, { top: "No price yet", topColor: "late" }],
    [null, undefined],
  ])("Given who owes is asked and they owe %s, then the end says %o (B1002)", (owesCents, end) => {
    expect(customerLook(item({ owesCents }), ZONE, NOW, true).end).toEqual(end);
  });

  it("Given the time zone is not read yet, then the line has no day, never a wrong one", () => {
    expect(customerLook(item(), undefined, NOW).line).toBe("Lockout");
  });
});

describe("one customer", () => {
  it("Given a customer, then the top says where they are and since when, what they paid and how many jobs", () => {
    const customer = card({ lastAddress: "1 Bank St, Summit, NJ 07901", spentCents: 291000 });

    const head = customerHead(customer, 7, ZONE, NOW);

    expect(head.subtitle).toBe("1 Bank St, Summit. With you since March.");
    expect(head.numbers.map(({ label, value }) => [label, value])).toEqual([
      ["Paid you", "$2,910"],
      ["Jobs", "7"],
      ["Last job", "Today"],
    ]);
    expect(head.jobsTab).toBe("Jobs 7");
  });

  it("Given a last job over New Year, then its day needs no year; an old one has it", () => {
    const last = (day: string) =>
      customerHead(
        card({ lastJob: { start: at(day), jobType: "Rekey" } }),
        1,
        ZONE,
        NOW,
      ).numbers.at(-1)?.value;

    expect(last("2027-01-02")).toBe("Jan 2");
    expect(last("2025-03-02")).toBe("Mar 2, 2025");
  });

  it("Given no address and no jobs, then neither is made up", () => {
    const head = customerHead(card({ lastAddress: null, lastJob: null }), 0, ZONE, NOW);

    expect(head.subtitle).toBe("With you since March.");
    expect(head.jobsTab).toBe("Jobs");
  });

  it("Given their jobs, then the open ones come first, the soonest first, and the others stay in their order", () => {
    const jobs = [
      job(5, { status: "accepted", start: at("2026-12-30") }),
      job(4, { status: "new", start: at("2026-12-24") }),
      job(3, { status: "canceled", start: at("2026-12-20") }),
      job(2, { start: at("2026-12-19") }),
    ];

    const rows = customerJobs(jobs);

    expect(rows.map(({ job: one, part }) => [one.number, part.title, part.isLast])).toEqual([
      [4, "Coming up", false],
      [5, undefined, true],
      [3, "Before", false],
      [2, undefined, true],
    ]);
  });

  it("Given an open job, then it says when, who, the told price and its step in color", () => {
    const row = customerJobLook(
      job(1, { status: "accepted", start: at("2026-12-28"), quotedPriceCents: 42000 }),
      ZONE,
      NOW,
    );

    expect(row).toMatchObject({
      title: "Lockout",
      line: "Monday, 2:00 PM, Dani",
      end: { top: "$420", under: "Accepted", underColor: "accepted" },
    });
  });

  it("Given a done job, then only its money; not paid is red, also with no price yet; a canceled one has no money", () => {
    const priced = { amountCents: 68000, taxCents: 0, taxBasisPoints: 0, totalCents: 68000 };
    const noPrice = { amountCents: null, taxCents: null, taxBasisPoints: null, totalCents: null };
    const endOf = (parts: Parameters<typeof job>[1]) =>
      customerJobLook(job(1, parts), ZONE, NOW).end;

    expect(endOf({ amountCents: 15000 })).toEqual({ top: "$150" });
    // With the tax on top, as the receipt says.
    expect(endOf({ amountCents: 15000, taxCents: 1200 })).toEqual({ top: "$162" });
    expect(endOf({ amountCents: null, notPaid: priced })).toEqual({
      top: "$680",
      under: "Not paid",
      underColor: "late",
    });
    expect(endOf({ amountCents: null, notPaid: noPrice })).toEqual({
      under: "Not paid",
      underColor: "late",
    });
    expect(endOf({ status: "canceled", quotedPriceCents: 9000 })).toEqual({ under: "Canceled" });
  });

  it("Given the person's own job, then it says Owned by you and not their name (B964)", () => {
    const own = job(1, { techId: "me", techName: "Olive Carter" });
    expect(customerJobLook(own, ZONE, NOW, "me").line).toContain("Owned by you");
    expect(customerJobLook(own, ZONE, NOW, "me").line).not.toContain("Olive");
    expect(customerJobLook(own, ZONE, NOW, "someone").line).toContain("Olive");
  });

  it("Given a job of tomorrow, then it says that and not its date", () => {
    const row = customerJobLook(job(1, { status: "accepted", start: at("2026-12-24") }), ZONE, NOW);
    expect(row.line).toMatch(/^Tomorrow, /);
  });

  it("Given notes, then they are under the line", () => {
    expect(customerJobLook(job(1, { notes: "Side door" }), ZONE, NOW).note).toBe("Side door");
  });
});
