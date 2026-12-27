// Test support: one job as the API answers Owner job and Edit job, for the tests of the v4 look (B643).
import type { NextTimeNote, PermissionKey } from "@jovi/shared";
import {
  bad,
  fakeRoutes,
  good,
  type Node,
  never,
  type Page,
  seen,
} from "../../../test/screen.fake";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
export const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";
export const LOCKOUT = "0193b6a0-7c00-7000-8000-0000000000e1";
export const OWNER: PermissionKey[] = [
  "job.view_all",
  "job.cancel",
  "job.assign",
  "job.create",
  "job.close",
  "team.manage",
];
/** Today, 2:10 PM in the business's zone; the tests run on this day. */
export const NOW = "2026-12-26T16:00:00.000Z";
const AT = "2026-12-26T20:10:00.000Z";

export const job = {
  id: JOB,
  businessId: A,
  number: 1042,
  status: "accepted",
  urgent: false,
  jobTypeId: LOCKOUT,
  jobType: {
    name: "Lockout",
    icon: "lock",
    durationMinutes: 60,
    priceMinCents: null,
    priceMaxCents: null,
  },
  scheduledAt: AT,
  createdAt: "2026-12-26T14:00:00.000Z",
  durationMinutes: 60,
  techId: DANI as string | null,
  techName: "Dani" as string | null,
  quotedPriceCents: 18_000 as number | null,
  taxBasisPoints: null as number | null,
  jobPercent: null as number | null,
  leadSource: null,
  customer: {
    id: "0193b6a0-7c00-7000-8000-0000000000d9",
    name: "Maria Lopez",
    phone: null,
    address: "412 Elm St",
    notes: "Gate code 4",
  },
  customFieldList: [],
  timeline: [],
  openOffers: [],
  givenBack: null as { techName: string | null; at: string; reason: string } | null,
  nextTimeNote: null as NextTimeNote | null,
};
export const waiting = { status: "new", techId: null, techName: null };

export const preview = {
  jobId: JOB,
  jobPercent: null as number | null,
  followPercent: 35,
  techName: "Dani" as string | null,
  percent: 35,
  quotedPriceCents: 18_000 as number | null,
  partsCents: 2_000,
  split: { netCents: 16_000, techCutCents: 5_600, businessKeepsCents: 10_400 } as object | null,
};

export const LOCKOUT_TYPE = { id: LOCKOUT, name: "Lockout", durationMinutes: 60, fields: [] };
export const REKEY_TYPE = {
  id: "0193b6a0-7c00-7000-8000-0000000000e2",
  name: "Rekey",
  durationMinutes: 90,
  fields: [],
};

/** The API with this job; a test puts its own answers in `routes`. */
export function ownerApi(
  parts: Partial<typeof job> = {},
  routes: Parameters<typeof fakeRoutes>[0] = {},
) {
  seen.businesses = { [A]: OWNER };
  return fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobDetail: () => good({ job: { ...job, ...parts } }),
    previewJobPercent: () => good({ preview }),
    listJobTypes: () => good({ jobTypes: [LOCKOUT_TYPE, REKEY_TYPE] }),
    ...routes,
  });
}

/** The states of a job that does not show: its answer, its words, its button, and if it is red. */
export const JOB_STATES = [
  ["loading", never, ["Loading the job…"], null, false],
  [
    "failed",
    () => bad("internal_error", 500),
    ["This job couldn't load", "Nothing was changed. Try again."],
    "Try again",
    true,
  ],
  [
    "offline",
    () => bad("service_unavailable"),
    ["You're offline", "Connect to see this job."],
    "Check connection",
    false,
  ],
] as const;

type Part = Exclude<Node, string>;
/** Every part inside this one, itself too. */
export const inside = (node: Part): Part[] => [
  node,
  ...node.kids.flatMap((kid) => (typeof kid === "string" ? [] : inside(kid))),
];
const wordsIn = (node: Part): string[] =>
  node.kids.flatMap((kid) => (typeof kid === "string" ? [kid] : wordsIn(kid)));

/** The part of this kind that has these words in it. */
export const partWith = (page: Page, type: string, word: string) =>
  page.all().find((node) => node.type === type && wordsIn(node).includes(word));

/** A v4 button is the main one unless it says otherwise. */
export const lookOf = (page: Page, label: string) => {
  const button = page.button(label);
  return button && (button.variant ?? "primary");
};
