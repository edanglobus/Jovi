// Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs (acceptance "Web Resend to"). Design:
// jobs-resend-pick-techs (223:12143). The Resend to list's rows, order, words and main button in
// plain .ts, tested in node. Dates: noon Tuesday 2026-12-15 in America/Chicago (UTC-6).
// Assumed shape of `resend.ts`:
// - resendRows({ techs, openOffers, callerId, timeZone, now, refused?, declined? }) -> ResendRow[]
//   ResendRow { id, name, detail, pickable }: techs holding an open offer first, in `openOffers`
//   order, then the rest in `getFreeTechs` order, never the caller; ids in `refused` read the
//   refused words and cannot be picked; ids in `declined` (job detail `declinedTechIds`) read
//   "Declined", cannot be picked and come after every row that can (issue 525 default)
// - resendButton(picked, sending) -> { label, disabled }: off with none picked or while sending
// - refusedTechIds(details, sentIds) -> the sent ids at the paths techIds.<n> of a 400 answer
import type { FreeTech, JobOpenOffer } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { refusedTechIds, resendButton, resendRows } from "./resend";

const CHICAGO = "America/Chicago";
const NOW = new Date("2026-12-15T18:00:00.000Z");
const CALLER = "0193b6a0-7c00-7000-8000-0000000000a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a3";
const SARA = "0193b6a0-7c00-7000-8000-0000000000a4";
const OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000e1";

const free = (id: string, name: string, parts: Partial<FreeTech> = {}): FreeTech => ({
  id,
  name,
  current: false,
  overlapMinutes: 0,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 0,
  clashes: [],
  ...parts,
});

// getFreeTechs order: Carlos, the caller, Sara, Mike, Dani.
const techs: FreeTech[] = [
  free(CARLOS, "Carlos"),
  free(CALLER, "Avi"),
  // A job 4:00 to 5:30 PM Chicago that meets this job.
  free(SARA, "Sara", {
    overlapMinutes: 60,
    clashes: [{ jobId: OTHER_JOB, start: "2026-12-15T22:00:00.000Z", minutes: 90 }],
  }),
  free(MIKE, "Mike"),
  free(DANI, "Dani"),
];

// Dani's offer sent 12 minutes ago, Mike's 10.
const openOffers: JobOpenOffer[] = [
  { techId: DANI, techName: "Dani", sentAt: "2026-12-15T17:48:00.000Z" },
  { techId: MIKE, techName: "Mike", sentAt: "2026-12-15T17:50:00.000Z" },
];

const rows = (refused: readonly string[] = []) =>
  resendRows({ techs, openOffers, callerId: CALLER, timeZone: CHICAGO, now: NOW, refused });

const rowOf = (id: string, refused: readonly string[] = []) =>
  rows(refused).find((row) => row.id === id);

describe("Resend to list (B297)", () => {
  it("Given open offers to Dani and Mike and free techs Carlos and Sara, when the list shows, then Dani and Mike come first in `openOffers` order, then the rest in free-techs order, and the caller is not listed", () => {
    const input = { techs, openOffers, callerId: CALLER, timeZone: CHICAGO, now: NOW };

    const shown = resendRows(input);

    expect(shown.map((row) => row.name)).toEqual(["Dani", "Mike", "Carlos", "Sara"]);
  });

  it('Given Dani\'s open offer was sent 12 minutes ago, when her row shows, then it reads "Has the offer · sent 12 min ago"', () => {
    const id = DANI;

    const row = rowOf(id);

    expect(row?.detail).toBe("Has the offer · sent 12 min ago");
    expect(row?.pickable).toBe(true);
  });

  it('Given Carlos has no offer and no clash, when his row shows, then it reads "Free then · gets a new offer"', () => {
    const id = CARLOS;

    const row = rowOf(id);

    expect(row?.detail).toBe("Free then · gets a new offer");
    expect(row?.pickable).toBe(true);
  });

  it('Given Sara has a job 4:00 to 5:30 PM that meets this job, when her row shows, then it reads "Busy then · 4:00–5:30 PM" and she can be picked', () => {
    const id = SARA;

    const row = rowOf(id);

    expect(row?.detail).toBe("Busy then · 4:00–5:30 PM");
    expect(row?.pickable).toBe(true);
  });

  it('Given Carlos declined this job\'s offer (`declinedTechIds`), when his row shows, then it reads "Declined", its checkbox is off, and it comes after every row that can be picked', () => {
    const declined = [CARLOS];

    const shown = resendRows({
      techs,
      openOffers,
      callerId: CALLER,
      timeZone: CHICAGO,
      now: NOW,
      declined,
    });

    expect(shown.map((row) => row.name)).toEqual(["Dani", "Mike", "Sara", "Carlos"]);
    expect(shown.at(-1)).toMatchObject({ id: CARLOS, detail: "Declined", pickable: false });
  });

  it('Given the list just opened, when the footer shows, then nothing is picked and the main button reads "Resend to 0" and is off', () => {
    const picked = 0;

    const main = resendButton(picked, false);

    expect(main).toEqual({ label: "Resend to 0", disabled: true });
  });

  it('Given Dani and Carlos are picked, when the footer shows, then the main button reads "Resend to 2"', () => {
    const picked = 2;

    const main = resendButton(picked, false);

    expect(main).toEqual({ label: "Resend to 2", disabled: false });
  });

  it("Given the send is in flight, when Resend to N is pressed again, then no second call is sent and the button is off", () => {
    const picked = 2;

    const main = resendButton(picked, true);

    expect(main.disabled).toBe(true);
  });

  it('Given the send answers 400 with `techIds.1`, when it is done, then Carlos\'s row reads "Can\'t get offers now", is unpicked and off, Dani stays picked, and the button reads "Resend to 1"', () => {
    const details = [{ path: "techIds.1", message: "Not an active member who can accept" }];

    const refused = refusedTechIds(details, [DANI, CARLOS]);
    const carlos = rowOf(CARLOS, refused);
    const dani = rowOf(DANI, refused);

    expect(refused).toEqual([CARLOS]);
    expect(carlos).toMatchObject({ detail: "Can't get offers now", pickable: false });
    expect(dani?.pickable).toBe(true);
    expect(resendButton(1, false)).toEqual({ label: "Resend to 1", disabled: false });
  });
});
