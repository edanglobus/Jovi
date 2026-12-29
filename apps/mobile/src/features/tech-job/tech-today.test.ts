// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352): a tech's Today, the words of the offers, the
// next job and later today. Answers to an offer: today-offers.test.ts. The switch: taking-jobs.test.ts.
//
// Assumed door (`./tech-today`):
//   offerCards(offers, { now, timeZone, miles })   { jobId, title, line, sent, href }[]; `miles`: Map by job id
//   offersProblem(errorCode)   { text, action } over Today's other parts, or null
//   offerMilesOptions(phone, measureOf, offer)   query options; `measureOf(offer)` gives a MeasureMiles
//   techToday({ now, schedule, earlier, saved, works, businesses })   { next, later, empty }
//     `works`: Map by job id of what getJobWork answered; null: the API says it is not theirs any more
//     next: { jobId, label, when, title, line, step: { label, to } | null, call: url | null, href } | null
//     later: { id, title, line, href }[]; `empty`: the words in place of the next job, or null
//   opensDirections(to, moved)            whether a move opens directions
//   scheduleProblem({ state, hasData })   { title, action } or null; `state` as scheduleState gives it
import type { BusinessActions, JobWork, ScheduleJob } from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import {
  A,
  at,
  B,
  jobId,
  NOW,
  offer,
  savedClose,
  savedMove,
  schedule,
  scheduled,
  tech,
  workOf,
} from "../../../test/today.fake";
import { jobRoute, offerRoute } from "./routes";
import {
  answerDenied,
  answerExplainer,
  type PermissionStatus,
  type PhoneLocation,
  planMove,
} from "./status-point";
import { afterMove } from "./work";

// Loaded per test, so each test fails on its own while the module is missing.
const load = () => import("./tech-today");

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
/** The file's code without comments; a file that is not there yet is empty. */
const read = (path: string) => {
  const url = new URL(path, import.meta.url);
  if (!fs.existsSync(url)) return "";
  return fs.readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
};

/** The card, with how it moves the job and what it asks about the phone's location: Today's lists use the same two. */
const cardSource = () =>
  ["components/NextJobCard.tsx", "hooks/use-move-there.ts", "components/LocationQuestions.tsx"]
    .map((path) => read(`./${path}`))
    .join("\n");

const TIME_ZONE = "America/Chicago";
const offerView = (miles: [string, number | null][] = []) => ({
  now: NOW,
  timeZone: TIME_ZONE,
  miles: new Map(miles),
});

describe("offers", () => {
  it('Given two open offers, then two cards show, newest first, with type, time, area and "Sent 2 min ago", and no address, phone, customer or price', async () => {
    const { offerCards } = await load();
    // What an offer must never show, should an answer ever hold it.
    const secret = {
      address: "12 Oak St",
      phone: "+15125550101",
      customerName: "Sarah Miller",
      quotedPriceCents: 18500,
    };
    const newest = { ...offer("c1"), ...secret };
    const older = offer("c2", { jobType: { name: "Lockout", icon: "key" }, sentAt: at("09:21") });

    const cards = offerCards([newest, older], offerView());

    expect(cards.map(({ title, line, sent }) => [title, line, sent])).toEqual([
      ["Rekey", "5:15 PM, Round Rock", "Sent 2 min ago"],
      ["Lockout", "5:15 PM, Round Rock", "Sent 20 min ago"],
    ]);
    expect(JSON.stringify(cards)).not.toMatch(/Oak|5125550101|Sarah|18500|\$185/);
  });

  it('Given an offer with no time, then it says "Now"; an urgent one says "Urgent"', async () => {
    const { offerCards } = await load();
    const offers = [
      offer("c1", { scheduledAt: null }),
      offer("c2", { scheduledAt: null, urgent: true, area: null }),
    ];

    const lines = offerCards(offers, offerView()).map((card) => card.line);

    expect(lines).toEqual(["Now, Round Rock", "Urgent, Now"]);
  });

  /** One offer on Today, drawn twice (the list was read again) while it stays open. */
  async function measured(status: PermissionStatus, miles: number | null) {
    const { offerCards, offerMilesOptions } = await load();
    const did: string[] = [];
    const phone: PhoneLocation = {
      status: async () => status,
      ask: async () => {
        did.push("ask");
        return status;
      },
      current: async () => {
        did.push("read");
        return { lat: 30.5, lng: -97.7 };
      },
    };
    const measureOf = () => async () => {
      did.push("measure");
      if (miles === null) throw new Error("no answer");
      return { ok: true as const, value: { miles } };
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const show = async () => {
      const observer = new QueryObserver(client, offerMilesOptions(phone, measureOf, offer("c1")));
      observer.subscribe(() => undefined);
      await new Promise((done) => setTimeout(done, 5));
      return observer.getCurrentResult().data ?? null;
    };

    await show();
    const answer = await show();
    client.clear();

    const [card] = offerCards([offer("c1")], offerView([[jobId("c1"), answer]]));
    return { did, line: card?.line };
  }

  it('Given location is allowed, then the card adds "about 8 mi"; a refresh of the list measures nothing again; not allowed or failed: no distance and no question', async () => {
    const allowed = await measured("granted", 8);
    const notAllowed = await measured("undetermined", 8);
    const failed = await measured("granted", null);

    expect(allowed).toEqual({
      did: ["read", "measure"],
      line: "5:15 PM, Round Rock, about 8 mi",
    });
    expect(notAllowed).toEqual({ did: [], line: "5:15 PM, Round Rock" });
    expect(failed).toEqual({ did: ["read", "measure"], line: "5:15 PM, Round Rock" });
  });

  it("Given an offer that shows its distance, when another screen reads everything again, then nothing is measured again", async () => {
    const { offerMilesOptions } = await load();
    let measures = 0;
    const phone: PhoneLocation = {
      status: async () => "granted",
      ask: async () => "granted",
      current: async () => ({ lat: 30.5, lng: -97.7 }),
    };
    const measureOf = () => async () => {
      measures += 1;
      return { ok: true as const, value: { miles: 8 } };
    };
    const client = new QueryClient();
    const observer = new QueryObserver(client, offerMilesOptions(phone, measureOf, offer("c1")));
    observer.subscribe(() => undefined);
    await vi.waitFor(() => expect(observer.getCurrentResult().data).toBe(8));

    await client.invalidateQueries();
    client.clear();

    expect(measures).toBe(1);
  });

  it("Given the words of the card are tapped, then the offer page opens", async () => {
    const { offerCards } = await load();

    const [card] = offerCards([offer("c1")], offerView());

    expect(card?.href).toEqual(offerRoute(A, jobId("c1")));
  });

  it("Given offers that can't load, then the words and Try again show, and the rest of Today stays", async () => {
    const { offersProblem } = await load();

    const problems = ["internal_error", "service_unavailable", null].map((code) =>
      offersProblem(code),
    );

    expect(problems).toEqual([
      { text: "We couldn't load your job offers.", action: "Try again" },
      { text: "No connection. Offers show when you're back online.", action: "Try again" },
      null,
    ]);
  });
});

type Input = Parameters<Awaited<ReturnType<typeof load>>["techToday"]>[0];
const inputOf = (jobs: ScheduleJob[], parts: Partial<Input> = {}): Input => ({
  now: NOW,
  schedule: schedule(jobs),
  earlier: [],
  saved: [],
  works: new Map<string, JobWork | null>(),
  businesses: tech,
  ...parts,
});
async function dayOf(jobs: ScheduleJob[], parts: Partial<Input> = {}) {
  const { techToday } = await load();
  return techToday(inputOf(jobs, parts));
}

const sarahs = scheduled("c1", "10:30");
const lindas = scheduled("c2", "13:30", {
  jobType: { name: "Smart lock install", icon: "lock" },
  address: "8 Elm St",
});
const graces = scheduled("c3", "15:00", { jobType: { name: "Lock change", icon: "lock" } });
const works = new Map([
  [sarahs.id, workOf(sarahs, "Sarah Miller")],
  [lindas.id, workOf(lindas, "Linda Park", "+15125550102")],
]);

describe("next job", () => {
  it("Given a job on the way and two accepted ones, then the one on the way is the next job; given only accepted ones, the earliest", async () => {
    const onTheWay = { ...graces, status: "on_the_way" as const };

    const moving = await dayOf([sarahs, lindas, onTheWay]);
    const accepted = await dayOf([sarahs, lindas, graces]);

    expect(moving.next).toMatchObject({ jobId: graces.id, label: "On the way" });
    expect(accepted.next).toMatchObject({ jobId: sarahs.id, label: "Next job" });
  });

  it("Given a job arrived since before midnight, then it is still the next job", async () => {
    const night = scheduled("d1", "23:30", { day: "2026-12-21", status: "arrived" });
    const forgotten = scheduled("d2", "09:00", { day: "2026-12-21" });

    const withNight = await dayOf([sarahs], { earlier: [forgotten, night] });
    const onlyForgotten = await dayOf([sarahs], { earlier: [forgotten] });

    expect(withNight.next).toMatchObject({ jobId: night.id, label: "Arrived" });
    expect(onlyForgotten.next?.jobId).toBe(sarahs.id);
  });

  it("Given a close or a move that waits on the phone, then a closed job is skipped and a moved one shows its saved status", async () => {
    const closed = await dayOf([{ ...sarahs, status: "arrived" }, lindas], {
      saved: [savedClose(sarahs)],
    });
    const moved = await dayOf([sarahs, lindas], { saved: [savedMove(lindas, "on_the_way")] });

    expect(closed.next?.jobId).toBe(lindas.id);
    expect(closed.later).toEqual([]);
    expect(moved.next).toMatchObject({
      jobId: lindas.id,
      label: "On the way",
      step: { label: "I've arrived", to: "arrived" },
    });
  });

  it('Given an accepted job in 49 minutes, then "In 49 min"; over an hour "In 1 h 5 min"; passed, "Due now"; on another day, the day and no main button', async () => {
    const jobs = [
      sarahs,
      scheduled("c1", "10:46"),
      scheduled("c1", "09:30"),
      scheduled("c1", "10:30", { day: "2026-12-23" }),
      scheduled("c1", "10:30", { day: "2026-12-26" }),
    ];

    const cards = await Promise.all(jobs.map(async (job) => (await dayOf([job])).next));

    expect(cards.map((card) => card?.when)).toEqual([
      "In 49 min",
      "In 1 h 5 min",
      "Due now",
      "Tomorrow",
      "Sat, Dec 26",
    ]);
    expect(cards.map((card) => card?.step?.label ?? null)).toEqual([
      "On my way",
      "On my way",
      "On my way",
      null,
      null,
    ]);
  });

  it("Given Call, then it opens the phone's app; until the job is read there is no Call and the card shows its type, time and address", async () => {
    const waiting = await dayOf([sarahs]);
    const ready = await dayOf([sarahs], { works });

    expect(waiting.next).toMatchObject({
      title: "Lockout",
      line: "10:30 AM, 12 Oak St",
      call: null,
    });
    expect(ready.next).toMatchObject({
      title: "Sarah Miller",
      line: "Lockout, 10:30 AM, 12 Oak St",
      call: "tel:+15125550101",
    });
    expect(cardSource()).toContain("Linking.openURL(");
  });

  it("Given the card's words are tapped, then the job page opens", async () => {
    const { next } = await dayOf([sarahs], { works });

    expect(next?.href).toEqual(jobRoute(A, sarahs.id));
  });

  it('Given on the way, then the button is "I\'ve arrived"; arrived, "Close the job" opens the close screen; without `job.close`, no button', async () => {
    const noClose = { [A]: ["job.accept", "job.update_status"] } as BusinessActions;
    const arrived = { ...sarahs, status: "arrived" as const };

    const onTheWay = await dayOf([{ ...sarahs, status: "on_the_way" }]);
    const closer = await dayOf([arrived]);
    const other = await dayOf([arrived], { businesses: noClose });

    expect(onTheWay.next?.step).toEqual({ label: "I've arrived", to: "arrived" });
    expect(closer.next?.step).toEqual({ label: "Close the job", to: "close" });
    expect(other.next).toMatchObject({ jobId: sarahs.id, step: null });
    expect(cardSource()).toMatch(/closeRoute\([^)]*"done"\)/);
  });

  it("Given a job that left the schedule or answers 404, then its name, phone and address leave the page", async () => {
    const before = JSON.stringify(await dayOf([sarahs, lindas], { works }));

    const left = JSON.stringify(await dayOf([lindas], { works }));
    const gone = JSON.stringify(
      await dayOf([sarahs, lindas], { works: new Map([...works, [sarahs.id, null]]) }),
    );

    const secrets = /Sarah Miller|5125550101|12 Oak St/;
    expect(before).toMatch(secrets);
    expect(left).not.toMatch(secrets);
    expect(gone).not.toMatch(secrets);
    expect(gone).toContain("Linda Park");
  });

  it('Given no job, then "Your next job shows here" and outline rows; with a job, neither', async () => {
    const none = await dayOf([]);
    const some = await dayOf([sarahs]);

    expect(none).toMatchObject({ next: null, later: [], empty: "Your next job shows here" });
    expect(some.empty).toBeNull();
    expect(cardSource()).toContain("<OutlineRows");
  });

  // B864. Spec: agent-os/specs/2026-12-27-1335-today-talks
  it("Given a job of a later day, then the day is quiet; with one today, one left open from before midnight, or those not read yet, it is not", async () => {
    const tomorrow = { ...sarahs, day: "2099-01-01", start: "2099-01-01T16:00:00.000Z" };
    const quiet = async (...args: Parameters<typeof dayOf>) => (await dayOf(...args)).isQuiet;

    expect(await quiet([], { earlier: [] })).toBe(true);
    expect(await quiet([tomorrow], { earlier: [] })).toBe(true);
    expect(await quiet([sarahs], { earlier: [] })).toBe(false);
    expect(await quiet([], { earlier: [{ ...sarahs, day: "2020-01-01" }] })).toBe(false);
    expect(await quiet([], { earlier: undefined })).toBe(false);
  });
});

describe("On my way", () => {
  it("Given the next job, when On my way is tapped, then the status moves once and directions open", async () => {
    const { opensDirections } = await load();
    const card = cardSource();

    const afterMove = opensDirections("on_the_way", { kind: "moved" });
    const afterArrived = opensDirections("arrived", { kind: "moved" });
    const beforeAnswer = opensDirections("on_the_way", null);

    expect([afterMove, afterArrived, beforeAnswer]).toEqual([true, false, false]);
    // The question which map app: next-job-directions.test.ts.
    expect(card).toContain("openDirections(");
    // One move: the job page's own hook, and the button waits while it is on its way.
    expect(card).toMatch(/\buseJobWork\(/);
    expect(card).toMatch(/(?:loading|disabled)=\{[^}]*\bmoving\b/);
  });

  it("Given On my way for the first time, then the location explainer shows first; Not now moves with no point; Open Settings moves nothing", async () => {
    const phone: PhoneLocation = {
      status: async () => "undetermined",
      ask: async () => "denied",
      current: async () => null,
    };
    const card = cardSource();

    const first = await planMove("on_the_way", phone);
    const notNow = await answerExplainer("not_now", phone);
    const settings = answerDenied("open_settings", () => undefined);

    expect([first, notNow, settings]).toEqual([
      { kind: "explainer" },
      { kind: "send" },
      { kind: "stay" },
    ]);
    // Both views show over Today, in a full screen Modal.
    expect(card).toMatch(/<Modal\b[\s\S]*<LocationExplainer\b/);
    expect(card).toMatch(/<Modal\b[\s\S]*<LocationDenied\b/);
  });

  it("Given no network, when On my way is tapped, then the move is saved, the card shows the saved status and directions open", async () => {
    const { opensDirections } = await load();

    const opens = opensDirections("on_the_way", { kind: "saved" });
    const { next } = await dayOf([sarahs], { saved: [savedMove(sarahs, "on_the_way")] });

    expect(opens).toBe(true);
    expect(next).toMatchObject({ label: "On the way", step: { to: "arrived" } });
  });

  it("Given the API refuses the move, then directions don't open and the job is read again", async () => {
    const { opensDirections } = await load();
    const error = { code: "illegal_status_change", message: "No" };
    const step = afterMove({ ok: false, status: 409, error });

    const opened = [
      step.outcome,
      { kind: "offline" } as const,
      { kind: "failed", error } as const,
    ].map((moved) => opensDirections("on_the_way", moved));

    expect(step.reread).toBe(true);
    expect(opened).toEqual([false, false, false]);
  });
});

describe("later today", () => {
  it('Given two later jobs today, then "1:30 PM, Linda Park", "Smart lock install"; with no name, "1:30 PM, Smart lock install" and the address, in the job\'s business time zone', async () => {
    const inNewYork = scheduled("c4", "15:30", { businessId: B, address: "5 Main St" });
    const tomorrow = scheduled("c5", "09:00", { day: "2026-12-23" });

    const named = await dayOf([sarahs, lindas, inNewYork, tomorrow], { works });
    const noName = await dayOf([sarahs, lindas], {
      works: new Map([[lindas.id, workOf(lindas, null)]]),
    });

    expect(named.later.map((row) => [row.title, row.line])).toEqual([
      ["1:30 PM, Linda Park", "Smart lock install"],
      ["4:30 PM, Lockout", "5 Main St"],
    ]);
    expect(named.later[0]?.href).toEqual(jobRoute(A, lindas.id));
    expect(noName.later.map((row) => [row.title, row.line])).toEqual([
      ["1:30 PM, Smart lock install", "8 Elm St"],
    ]);
  });

  it("Given an owner who also works jobs in their own business, then their jobs are not listed a second time under Later today; jobs of another employer are", async () => {
    const atB = scheduled("c4", "15:30", { businessId: B });
    const businesses = {
      [A]: ["job.view_all", "job.accept", "job.update_status"],
      [B]: ["job.accept", "job.update_status"],
    } as BusinessActions;

    const day = await dayOf([sarahs, lindas, atB], { businesses });

    // The next job is still theirs, from any business.
    expect(day.next?.jobId).toBe(sarahs.id);
    expect(day.later.map((row) => row.id)).toEqual([atB.id]);
  });
});

// Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B762).
describe("coming up", () => {
  const tomorrow = scheduled("d1", "09:00", { day: "2026-12-23" });
  const monday = scheduled("d2", "13:30", { day: "2026-12-28", address: "8 Elm St" });

  it("Given jobs tomorrow and on Monday, then the first is the next job, and the other is under Coming up", async () => {
    const day = await dayOf([tomorrow, monday]);

    expect(day.next?.jobId).toBe(tomorrow.id);
    expect(day.comingUp.map((row) => [row.id, row.title, row.line])).toEqual([
      [monday.id, "Lockout", "Mon, Dec 28, 1:30 PM, 8 Elm St"],
    ]);
    expect(day.comingUp[0]?.href).toEqual(jobRoute(A, monday.id));
  });

  it("Given a job today, then tomorrow's is under Coming up and not under Rest of today", async () => {
    const day = await dayOf([sarahs, tomorrow]);

    expect(day.later).toEqual([]);
    expect(day.comingUp.map((row) => row.line)).toEqual(["Tomorrow, 9:00 AM, 12 Oak St"]);
  });

  it("Given a business with a board, then its jobs are not under the tech's own Coming up", async () => {
    const businesses = {
      [A]: ["job.view_all", "job.accept", "job.update_status"],
      [B]: ["job.accept", "job.update_status"],
    } as BusinessActions;
    const atB = { ...monday, id: "at-b", businessId: B };

    const day = await dayOf([sarahs, tomorrow, atB], { businesses });

    expect(day.comingUp.map((row) => row.id)).toEqual([atB.id]);
  });
});

// Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B764).
describe("Do it now on a tech's Today", () => {
  const tomorrow = scheduled("d1", "09:00", { day: "2026-12-23" });
  const monday = scheduled("d2", "13:30", { day: "2026-12-28" });

  it("Given a next job of another day, then it has Do it now, and so has one under Coming up", async () => {
    const day = await dayOf([tomorrow, monday]);

    expect(day.next?.step).toBeNull();
    expect(day.next?.now).toMatchObject({
      id: tomorrow.id,
      tech: null,
      planned: "Wed, Dec 23, 9:00 AM",
    });
    expect(day.comingUp[0]?.now).toMatchObject({ id: monday.id, planned: "Mon, Dec 28, 1:30 PM" });
  });

  it("Given another job later today, then its row has Do it now", async () => {
    const day = await dayOf([sarahs, lindas]);

    expect(day.later[0]?.now).toMatchObject({ id: lindas.id, planned: "Tue, Dec 22, 1:30 PM" });
  });

  it("Given a next job of today, then it has On my way and no Do it now", async () => {
    const day = await dayOf([sarahs]);

    expect(day.next?.step?.to).toBe("on_the_way");
    expect(day.next?.now).toBeNull();
  });
});

describe("no network", () => {
  it('Given the saved schedule with no network, then the next job and later jobs show from it; with none, "You\'re offline" and Check connection', async () => {
    const { scheduleProblem } = await load();

    const saved = scheduleProblem({ state: "offline", hasData: true });
    const none = scheduleProblem({ state: "offline", hasData: false });
    const failed = scheduleProblem({ state: "failed", hasData: false });
    const ready = scheduleProblem({ state: "ready", hasData: true });

    expect([saved, ready]).toEqual([null, null]);
    expect(none).toEqual({ title: "You're offline", action: "Check connection" });
    expect(failed).toMatchObject({ action: "Try again" });
  });
});
