// Data for the tests of a tech's Today. Now is 9:41 AM, Tuesday Dec 22 2026 in Chicago (UTC-6).
import type { BusinessActions, JobWork, MySchedule, OfferView, ScheduleJob } from "@jovi/shared";
import type { SavedClose, SavedMove } from "../src/features/tech-job/close-outbox";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
export const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
export const NOW = new Date("2026-12-22T15:41:00.000Z");
/** A UTC time by the clock in Chicago: at("13:30"). */
export const at = (clock: string, day = "2026-12-22") =>
  new Date(`${day}T${clock}:00-06:00`).toISOString();
export const jobId = (end: string) => `0193b6a0-7c00-7000-8000-0000000000${end}`;

export const TECH = ["job.accept", "job.update_status", "job.close"];
export const tech = { [A]: TECH, [B]: TECH } as BusinessActions;

export const offer = (end: string, parts: Partial<OfferView> = {}): OfferView => ({
  jobId: jobId(end),
  businessId: A,
  jobType: { name: "Rekey", icon: "key" },
  urgent: false,
  scheduledAt: at("17:15"),
  sentAt: at("09:39"),
  state: "open",
  area: "Round Rock",
  priceCents: null,
  keepPercent: null,
  keepCents: null,
  usualKeep: null,
  ...parts,
});

export function scheduled(
  end: string,
  clock: string,
  parts: Partial<ScheduleJob> = {},
): ScheduleJob {
  const day = parts.day ?? "2026-12-22";
  return {
    id: jobId(end),
    businessId: A,
    status: "accepted",
    urgent: false,
    jobType: { name: "Lockout", icon: "key" },
    address: "12 Oak St",
    start: at(clock, day),
    scheduledAt: at(clock, day),
    minutes: 60,
    day,
    ...parts,
  };
}

const today = "2026-12-22";
export const schedule = (jobs: ScheduleJob[]): MySchedule => ({
  businesses: [
    { id: A, name: "Key Pro", timeZone: "America/Chicago", today },
    { id: B, name: "Bob Locks", timeZone: "America/New_York", today },
  ],
  jobs,
});

/** The job as `getJobWork` answers it. */
export const workOf = (job: ScheduleJob, name: string | null, phone = "+15125550101"): JobWork => ({
  job: {
    id: job.id,
    number: 1042,
    businessId: job.businessId,
    customerId: jobId("f1"),
    jobTypeId: jobId("e1"),
    status: job.status,
    techId: ANN,
    address: job.address,
    scheduledAt: job.scheduledAt,
    urgent: job.urgent,
    quotedPriceCents: null,
    leadSource: null,
    notes: null,
    customFields: {},
    createdAt: at("08:00"),
    stuck: false,
    durationMinutes: job.minutes,
  },
  jobType: job.jobType,
  customFieldList: [],
  customer: { name, phone, email: null },
});

export const savedMove = (job: ScheduleJob, status: "on_the_way" | "arrived"): SavedMove => ({
  kind: "move",
  key: `move-${job.id}`,
  businessId: job.businessId,
  jobId: job.id,
  body: { businessId: job.businessId, status },
  savedAt: 1,
  notSent: null,
});
export const savedClose = (job: ScheduleJob): SavedClose => ({
  kind: "close",
  key: `close-${job.id}`,
  businessId: job.businessId,
  jobId: job.id,
  body: {
    businessId: job.businessId,
    result: "customer_canceled",
    cancelReason: "Customer canceled",
  },
  savedAt: 1,
  notSent: null,
});
