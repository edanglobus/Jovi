// The week of the approved picture (design/v4/calendar-customers/phone-calendar.png), for this feature's
// tests only: Tuesday, December 22, 2026, 2:10 PM in New York (UTC-5).
import type { BusinessActions, Calendar, CalendarJob } from "@jovi/shared";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
export const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
export const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a3";
export const NY = "America/New_York";
export const NOW = new Date("2026-12-22T19:10:00.000Z");
export const MONDAY = "2026-12-21";
export const TODAY = "2026-12-22";
export const OWNER = ["job.view_all", "job.create", "job.assign", "team.manage", "customer.view"];
export const TECH = ["job.accept", "job.update_status", "job.close"];

/** What the token says, by business. */
export const roles = (byBusiness: Record<string, string[]>) => byBusiness as BusinessActions;

export const job = (id: string, parts: Partial<CalendarJob> = {}): CalendarJob => ({
  id: `0193b6a0-7c00-7000-8000-0000000000${id}`,
  status: "accepted",
  urgent: false,
  techId: DANI,
  jobType: { name: "Rekey", icon: "key" },
  address: "1 Main St",
  start: "2026-12-22T22:15:00.000Z",
  minutes: 60,
  quotedPriceCents: null,
  offeredTo: 0,
  customerName: "Omar Haddad",
  lateSince: null,
  techPhone: null,
  ...parts,
});

export const james = job("c1", {
  status: "done",
  techId: MIKE,
  customerName: "James Carter",
  start: "2026-12-22T14:00:00.000Z",
});
export const sarah = job("c2", {
  status: "done",
  customerName: "Sarah Miller",
  jobType: { name: "Lockout", icon: "lock" },
  start: "2026-12-22T15:30:00.000Z",
});
export const linda = job("c3", {
  status: "on_the_way",
  techId: CARLOS,
  customerName: "Linda Park",
  start: "2026-12-22T18:30:00.000Z",
  lateSince: "2026-12-22T18:30:00.000Z",
});
export const kevin = job("c4", {
  status: "new",
  techId: null,
  customerName: "Kevin Brooks",
  jobType: { name: "Car key", icon: "car" },
  start: "2026-12-22T20:00:00.000Z",
});
export const omar = job("c5");
export const todaysJobs = [james, sarah, linda, kevin, omar];

export const week = (
  jobs: CalendarJob[] = todaysJobs,
  parts: Partial<Calendar> = {},
): Calendar => ({
  timeZone: NY,
  from: MONDAY,
  days: 7,
  techs: [
    { id: DANI, name: "Dani" },
    { id: MIKE, name: "Mike" },
    { id: CARLOS, name: "Carlos" },
  ],
  jobs,
  ...parts,
});
