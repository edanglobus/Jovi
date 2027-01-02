// Spec: agent-os/specs/2026-12-23-0011-web-side-panel-job (B374). The job panel's words and rules
// in node: head, footer, who can take it, money and history. The page tests show them together.
import type { CorrectionPreview, FreeTech, JobDetail, JobListItem } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { contactLinks, mapItems } from "../ui";
import { freeToSend, holderOf, panelTechs } from "./assign";
import { doneMoney } from "./correction";
import { historyLines } from "./detail";
import { panelFooter } from "./footer";
import { panelFacts, panelTitle } from "./head";
import { givenBackText, sendOutcome } from "./offers";

const CHICAGO = "America/Chicago";
/** 2:00 PM in Chicago. */
const NOW = new Date("2026-12-22T20:00:00.000Z");
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";
const SARA = "0193b6a0-7c00-7000-8000-0000000000a4";

const job = (parts: Partial<JobListItem> = {}): JobListItem => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  number: 1042,
  status: "new",
  urgent: false,
  jobType: { name: "Car key", icon: "key" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  customerName: "Kevin Brooks",
  address: "1 Main St",
  techId: null,
  techName: null,
  start: "2026-12-22T21:00:00.000Z",
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
  ...parts,
});
const customer = { name: "Kevin Brooks" } as JobDetail["customer"];

const tech = (id: string, parts: Partial<FreeTech> = {}): FreeTech => ({
  id,
  name: id === DANI ? "Dani" : id === MIKE ? "Mike" : "Sara",
  current: false,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 0,
  overlapMinutes: 0,
  clashes: [],
  ...parts,
});
const busy = tech(MIKE, {
  overlapMinutes: 15,
  jobsThatDay: 1,
  clashes: [{ jobId: "c", start: "2026-12-22T21:00:00.000Z", minutes: 75 }],
});

describe("panel head", () => {
  it.each([
    [60, "about 1 hr"],
    [90, "about 1 hr 30 min"],
    [45, "about 45 min"],
  ])("Given a job of %i minutes, then the facts say %s", (durationMinutes, length) => {
    const facts = panelFacts(
      job(),
      { customer, durationMinutes, jobType: { durationMinutes: 30 } },
      CHICAGO,
      NOW,
    );

    expect(facts).toBe(`Car key, Today, 3:00 PM, ${length}`);
  });

  it("Given a job done before its planned day, then the facts say both days (B627)", () => {
    const early = job({
      status: "done",
      start: "2026-12-24T22:00:00.000Z",
      plannedStart: "2026-12-27T16:00:00.000Z",
    });

    expect(panelFacts(early, null, CHICAGO, NOW)).toBe(
      "Car key, Closed Dec 24, 4:00 PM, Originally scheduled for Dec 27",
    );
  });

  it("Given a done job or no details yet, then the facts have no length", () => {
    const done = job({ status: "done", techId: DANI, techName: "Dani Reyes" });

    expect(
      panelFacts(
        done,
        { customer, durationMinutes: 60, jobType: { durationMinutes: 30 } },
        CHICAGO,
        NOW,
      ),
    ).toBe("Car key, Today, 3:00 PM, Dani Reyes");
    expect(panelFacts(job(), null, CHICAGO, NOW)).toBe("Car key, Today, 3:00 PM");
  });

  it("Given no customer in the details, then the title is the job type, said once", () => {
    const hidden = { customer: null, durationMinutes: 60, jobType: { durationMinutes: 60 } };

    expect(panelTitle(job(), null)).toBe("Kevin Brooks");
    expect(panelTitle(job(), hidden)).toBe("Car key");
    expect(panelFacts(job(), hidden, CHICAGO, NOW)).toBe("Today, 3:00 PM");
  });

  it("Given a customer with no phone or no address, then only the links that work are there", () => {
    const links = (parts: object) =>
      contactLinks({ phone: "", ...parts }).map(({ label, href }) => [label, href]);

    expect(links({ phone: "+13475550190" })).toEqual([
      ["Call", "tel:+13475550190"],
      ["Text", "sms:+13475550190"],
    ]);
    expect(links({})).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-26-1930-job-page-actions (B789).
  it("Given Map, then a menu has Google Maps, Apple Maps and Waze, each a link with the address", () => {
    const items = mapItems("1 Main St & 2nd");

    expect(items.map(({ label }) => label)).toEqual(["Google Maps", "Apple Maps", "Waze"]);
    expect(items.every(({ href }) => href?.endsWith("1%20Main%20St%20%26%202nd"))).toBe(true);
  });
});

describe("panel footer", () => {
  const all = {
    canAssign: true,
    canCancel: true,
    canEdit: true,
    canCorrect: true,
    canClose: true,
    canSeeAll: true,
    freeTechs: 2,
  };
  const none = {
    canAssign: false,
    canCancel: false,
    canEdit: false,
    canCorrect: false,
    canClose: false,
    canSeeAll: false,
    freeTechs: 2,
  };

  it("Given each status, then the main button is the next step", () => {
    const footer = (status: JobListItem["status"], parts = {}) =>
      panelFooter({ status, ...all, ...parts });

    expect(footer("new")).toEqual({ main: "send", others: ["cancel", "edit"] });
    expect(footer("new", { freeTechs: 0 }).main).toBeNull();
    expect(footer("offered").main).toBe("resend");
    expect(footer("arrived")).toEqual({ main: "close", others: ["cancel", "edit"] });
    expect(footer("done", { canEdit: false })).toEqual({ main: null, others: ["correct"] });
  });

  // Spec: agent-os/specs/2026-12-27-0140-web-getting-around (was not the main one, B521).
  it("Given an accepted or on the way job, then Close the job is the main button, as after Arrived", () => {
    for (const status of ["accepted", "on_the_way"] as const) {
      const footer = panelFooter({ status, ...all });

      expect(footer, status).toEqual({ main: "close", others: ["cancel", "edit"] });
    }
  });

  it("Given an accepted or on the way job and no `job.view_all`, or no `job.close`, then there is no Close the job", () => {
    for (const status of ["accepted", "on_the_way"] as const) {
      for (const missing of [{ canSeeAll: false }, { canClose: false }]) {
        const footer = panelFooter({ status, ...all, ...missing });

        expect(footer, status).toEqual({ main: null, others: ["cancel", "edit"] });
      }
    }
    expect(panelFooter({ status: "arrived", ...all, canSeeAll: false }).main).toBe("close");
  });

  it("Given a new or offered job, then there is no Close the job", () => {
    for (const status of ["new", "offered"] as const) {
      const { main, others } = panelFooter({ status, ...all });

      expect([main, ...others], status).not.toContain("close");
    }
  });

  it("Given no permissions, then no status has a button", () => {
    for (const status of [
      "new",
      "offered",
      "accepted",
      "on_the_way",
      "arrived",
      "done",
      "canceled",
    ] as const) {
      expect(panelFooter({ status, ...none })).toEqual({ main: null, others: [] });
    }
  });
});

describe("who can take it", () => {
  const start = "2026-12-22T21:00:00.000Z";
  const lines = (techs: FreeTech[], marks = {}, at = start) =>
    panelTechs({
      free: { techs, timeZone: CHICAGO, start: at },
      now: NOW,
      ...{ offered: [], declined: [], refused: [], ...marks },
    }).map(({ name, line }) => `${name}: ${line}`);

  it("Given free and busy techs, then the free come first, each with its time and jobs", () => {
    const dani = tech(DANI, { freeUntil: "2026-12-22T23:15:00.000Z", jobsThatDay: 2 });

    expect(lines([busy, dani, tech(SARA)])).toEqual([
      "Dani: Free until 5:15 PM, 2 jobs today",
      "Sara: Free, no jobs today",
      "Mike: Free from 4:15 PM, 1 job today",
    ]);
  });

  it("Given a job on another day, then the count is for that day", () => {
    expect(lines([tech(DANI, { jobsThatDay: 2 })], {}, "2026-12-24T21:00:00.000Z")).toEqual([
      "Dani: Free, 2 jobs that day",
    ]);
  });

  it("Given an offer, a decline or a refused send, then the tech's line says so", () => {
    const [offered] = lines([tech(DANI)], { offered: [DANI] });
    const [declined] = lines([tech(DANI)], { declined: [DANI] });
    const [refused] = lines([tech(DANI)], { refused: [DANI] });

    expect(new Set([offered, declined, refused]).size).toBe(3);
    for (const line of [offered, declined, refused]) {
      expect(line).toMatch(/^Dani: Free, no jobs today, ./);
    }
  });

  it("Given Send, then it asks only the free techs, never the caller, a decliner or a refused one", () => {
    const techs = [tech(DANI), busy, tech(SARA)];
    const nobody = { callerId: null, declined: [], refused: [] };

    expect(freeToSend(techs, nobody)).toEqual([DANI, SARA]);
    expect(freeToSend(techs, { ...nobody, callerId: DANI })).toEqual([SARA]);
    expect(freeToSend(techs, { ...nobody, declined: [SARA] })).toEqual([DANI]);
    expect(freeToSend(techs, { ...nobody, refused: [DANI, SARA] })).toEqual([]);
  });
});

describe("done job money", () => {
  // The numbers don't add up on purpose: they must show as sent, never the app's own sum.
  const preview = (parts: Partial<CorrectionPreview> = {}): CorrectionPreview => ({
    techPercent: 35,
    partsCents: 1000,
    paidTo: "tech",
    now: {
      amountCents: 18_500,
      techShareCents: 6_111,
      businessShareCents: 12_222,
      businessKeepsCents: 11_333,
    },
    after: null,
    ...parts,
  });
  const done = job({
    status: "done",
    techId: DANI,
    techName: "Dani Reyes",
    amountCents: 18_500,
    paymentMethod: "cash",
  });
  const said = (money: ReturnType<typeof doneMoney>) =>
    money.lines.map(({ label, value }) => `${label} ${value}`);

  it("Given the tech has the money, then it says what they keep and give you", () => {
    const money = doneMoney(done, preview());

    expect([money.who, money.amount]).toEqual(["Cash, Dani has it", "$185.00"]);
    expect(said(money)).toEqual([
      "Parts $10.00",
      "Tech share 35%",
      "Dani keeps $61.11",
      "Dani owes you $122.22",
    ]);
  });

  it("Given the business has the money and no parts, then it says what you give and keep", () => {
    const money = doneMoney(
      { ...done, paymentMethod: "card" },
      preview({ paidTo: "business", partsCents: 0 }),
    );

    expect(money.who).toBe("Card, you have it");
    expect(said(money)).toEqual(["Tech share 35%", "You owe Dani $61.11", "You keep $113.33"]);
  });

  it("Given the business loses money on the job, then its line is not green; a gain is", () => {
    const { now } = preview();
    const look = (parts: Parameters<typeof preview>[0]) =>
      doneMoney(done, preview(parts)).lines.at(-1)?.look;
    const lossKept = { ...now, businessKeepsCents: -2_000 };
    const lossGiven = { ...now, businessShareCents: -2_000 };

    expect(look({ paidTo: "business", now: lossKept })).toBeUndefined();
    expect(look({ paidTo: "tech", now: lossGiven })).toBeUndefined();
    expect(look({ paidTo: "business" })).toBe("positive");
    expect(look({ paidTo: "tech" })).toBe("positive");
  });
});

describe("history and banners", () => {
  it("Given changes of today and before, then the newest is first and today has only a time", () => {
    const lines = historyLines(
      {
        status: "accepted",
        openOffers: [],
        timeline: [
          { fromStatus: null, toStatus: "new", byName: "Avi", at: "2026-12-21T16:00:00.000Z" },
          {
            fromStatus: "offered",
            toStatus: "accepted",
            byName: "Dani",
            at: "2026-12-22T18:05:00.000Z",
          },
        ],
      } as unknown as JobDetail,
      CHICAGO,
      NOW,
    );

    expect(lines.map(({ text, time }) => [text, time])).toEqual([
      ["Accepted, Dani", "12:05 PM"],
      ["Created by Avi", "Dec 21, 10:00 AM"],
    ]);
  });

  it("Given a job given back, then the banner has who, when and why", () => {
    const at = "2026-12-22T18:05:00.000Z";
    const given = { techId: DANI, techName: "Dani", at, reason: "Van broke down" };

    const named = givenBackText(given, CHICAGO, NOW);

    expect(named?.title).toContain("Dani");
    expect(named?.body).toContain("Today, 12:05 PM");
    expect(named?.body).toContain("Van broke down");
    expect(givenBackText({ ...given, techName: null }, CHICAGO, NOW)?.title).not.toContain("null");
    expect(givenBackText(null, CHICAGO, NOW)).toBeNull();
  });

  it("Given a failed send, then it says it was not sent, or as Resend when the job is taken", () => {
    expect(sendOutcome("job_not_open").readAgain).toBe(true);
    expect(sendOutcome(null)).toMatchObject({ tryAgain: true, readAgain: false });
    expect(sendOutcome("internal_error")).toMatchObject({ tryAgain: false, readAgain: true });
  });
});

describe("who may change the tech (B789)", () => {
  const held = { status: "accepted", techId: "dani" } as const;

  it("Given both `job.assign` and `job.view_all`, then a job a tech holds can be moved; without one of them, or not held, it can't", () => {
    expect(holderOf(held, ["job.assign", "job.view_all"])).toEqual(held);
    expect(holderOf(held, ["job.assign"])).toBeNull();
    expect(holderOf(held, ["job.view_all"])).toBeNull();
    expect(holderOf({ ...held, status: "done" }, ["job.assign", "job.view_all"])).toBeNull();
    expect(holderOf(null, ["job.assign", "job.view_all"])).toBeNull();
  });
});
