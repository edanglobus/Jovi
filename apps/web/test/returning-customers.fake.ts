// Answers of `getReturningCustomers` and `listCallAgain` (B465), each checked against the contract's
// response schema, so a fake can't drift from the API. The example is December 22, 2026 of
// design/v4/insights/web-returning-customers. Never shipped.
// Spec: agent-os/specs/2026-12-24-0730-web-customers-come-back
import {
  type CallAgain,
  type CustomerNumbers,
  getReturningCustomers,
  listCallAgain,
  monthChoices,
  type ReturningCustomers,
} from "@jovi/shared";
import {
  CAR_KEY,
  CARLOS,
  DANI,
  daysIn,
  LOCKOUT,
  MIKE,
  REKEY,
  running,
  SAFE,
  SMART_LOCK,
} from "./owner-insights.fake";

const CHICAGO = "America/Chicago";
const customerId = (index: number) =>
  `0193b6a0-7c00-7000-8000-00000001${String(index).padStart(4, "0")}`;

/** The average follows from the rest, as in the API. */
export const customerNumbers = (
  jobsDone: number,
  chargedCents: number,
  keptCents: number,
): CustomerNumbers => ({
  jobsDone,
  chargedCents,
  keptCents,
  averageCents: jobsDone === 0 ? null : Math.round(chargedCents / jobsDone),
});
export const noJobs = customerNumbers(0, 0, 0);

const comeBack = (firstJobs: number, cameBack: number) => ({
  firstJobs,
  cameBack,
  rateBasisPoints: Math.round((cameBack * 10_000) / firstJobs),
});
export const typeRow = (jobTypeId: string, name: string, cameBack: number, firstJobs: number) => ({
  jobTypeId,
  name,
  ...comeBack(firstJobs, cameBack),
});
export const techRow = (
  techId: string | null,
  name: string | null,
  cameBack: number,
  firstJobs: number,
) => ({ techId, name, ...comeBack(firstJobs, cameBack) });

const best = (
  index: number,
  name: string | null,
  jobsDone: number,
  chargedCents: number,
  lastJobAt: string,
) => ({ customerId: customerId(index), name, jobsDone, chargedCents, lastJobAt });

const december: ReturningCustomers = {
  timeZone: CHICAGO,
  month: "2026-12",
  isRunning: true,
  throughDay: 22,
  hasCharts: true,
  numbers: {
    cameBack: customerNumbers(20, 424_000, 239_300),
    new: customerNumbers(67, 1_482_500, 808_100),
  },
  before: {
    month: "2026-11",
    throughDay: 22,
    cameBack: customerNumbers(17, 350_000, 200_000),
    new: customerNumbers(61, 1_276_000, 710_000),
  },
  expected: { keptCents: 263_000, jobsAdded: 2, jobsWithoutPrice: 1 },
  keptByDay: {
    month: running(1, 22, 9_000, 239_300),
    booked: running(22, 31, 239_300, 263_000),
    before: running(1, 30, 8_000, 270_000),
  },
  newAndReturning: {
    title: { kind: "share", shareBasisPoints: 2299, against: "same" },
    months: [
      { month: "2026-07", cameBack: 20, new: 62 },
      { month: "2026-08", cameBack: 30, new: 68 },
      { month: "2026-09", cameBack: 23, new: 63 },
      { month: "2026-10", cameBack: 31, new: 66 },
      { month: "2026-11", cameBack: 24, new: 81 },
      { month: "2026-12", cameBack: 20, new: 67 },
    ],
  },
  comeBackRate: {
    fromMonth: "2026-07",
    toMonth: "2026-09",
    ...comeBack(193, 43),
    jobTypes: {
      title: { kind: "comes_back_most", jobTypeId: SMART_LOCK, rateBasisPoints: 3500 },
      rows: [
        typeRow(SMART_LOCK, "Smart lock install", 7, 20),
        typeRow(REKEY, "Rekey", 15, 48),
        typeRow(CAR_KEY, "Car key", 8, 42),
        typeRow(LOCKOUT, "Lockout", 11, 69),
        typeRow(SAFE, "Safe opening", 2, 14),
      ],
    },
    techs: {
      title: { kind: "comes_back_most", techId: CARLOS },
      rows: [
        techRow(CARLOS, "Carlos", 14, 48),
        techRow(DANI, "Dani", 18, 82),
        techRow(MIKE, "Mike", 11, 63),
      ],
    },
  },
  callAgain: 6,
  bestCustomers: {
    title: { kind: "used_most", customerId: customerId(11), jobsDone: 9 },
    rows: [
      best(11, "Hill Country Rentals", 9, 214_000, "2026-12-18T18:00:00.000Z"),
      best(1, "Oak Hill Realty", 4, 96_000, "2026-08-20T18:00:00.000Z"),
      best(12, "Marta Silva", 4, 81_500, "2026-12-10T18:00:00.000Z"),
      best(3, "Lakeside Dental", 3, 74_500, "2026-08-12T18:00:00.000Z"),
      best(13, "Ben Carter", 3, 61_000, "2026-11-05T18:00:00.000Z"),
    ],
  },
};

/** The running December of the picture, or a finished month before it, with some parts changed. */
export function returningValue(
  month = "2026-12",
  parts: Partial<ReturningCustomers> = {},
): ReturningCustomers {
  const months = monthChoices(month).slice(0, 6).reverse();
  const before = months[4] as string;
  const finished: Partial<ReturningCustomers> =
    month === "2026-12"
      ? {}
      : {
          month,
          isRunning: false,
          throughDay: daysIn(month),
          numbers: {
            cameBack: customerNumbers(24, 530_000, 270_000),
            new: customerNumbers(81, 1_663_500, 971_700),
          },
          before: {
            month: before,
            throughDay: daysIn(before),
            cameBack: customerNumbers(17, 350_000, 200_000),
            new: customerNumbers(81, 1_730_000, 970_000),
          },
          expected: null,
          keptByDay: {
            month: running(1, daysIn(month), 8_000, 270_000),
            booked: [],
            before: running(1, daysIn(before), 7_000, 200_000),
          },
          newAndReturning: {
            title: { kind: "share", shareBasisPoints: 2286, against: "more" },
            months: months.map((one, index) => ({
              month: one,
              cameBack: index === 5 ? 24 : 17,
              new: 81,
            })),
          },
        };
  return getReturningCustomers.response.schema.parse({ ...december, ...finished, ...parts });
}

type Quiet = CallAgain["customers"][number];
export const quiet = (
  index: number,
  name: string | null,
  jobsDone: number,
  lastJobAt: string,
): Quiet => ({
  customerId: customerId(index),
  name,
  phone: `+1512555${String(index).padStart(4, "0")}`,
  jobsDone,
  lastJobAt,
});

/** The six of the picture, most charged first. */
export const sixQuiet: Quiet[] = [
  quiet(1, "Oak Hill Realty", 4, "2026-08-20T18:00:00.000Z"),
  quiet(2, "Nina Alvarez", 2, "2026-07-14T18:00:00.000Z"),
  quiet(3, "Lakeside Dental", 3, "2026-08-12T18:00:00.000Z"),
  quiet(4, "Tom Becker", 2, "2026-08-03T18:00:00.000Z"),
  quiet(5, "Maple Street Cafe", 2, "2026-07-02T18:00:00.000Z"),
  quiet(6, "Ray Dunn", 2, "2026-06-09T18:00:00.000Z"),
];

/** `total` counts all of them, also past the 100 an answer holds. */
export const callAgainValue = (customers = sixQuiet, total = customers.length): CallAgain =>
  listCallAgain.response.schema.parse({ timeZone: CHICAGO, total, customers });
