// Job types on the phone (B299, B582): the rows, the sheet's share and its words. The checks and the save
// are shared with the web (`job-type-rules.ts`, `job-type-save.ts` of `@jovi/shared`). The API decides.
// Specs: agent-os/specs/2026-12-21-0230-job-type-tech-share-phone, 2026-12-26-1635-phone-job-types-edit
import {
  type ApiClient,
  type ApiResult,
  type Cents,
  DEFAULT_TECH_PERCENT,
  formatMoney,
  getBusinessSplit,
  type JobType,
  type JobTypeFailure,
  type JobTypeLineCode,
  type JobTypePercent,
  listJobTypePercents,
  listJobTypes,
  listMembers,
  MAX_QUOTED_PRICE_CENTS,
  priceText,
  type Refused,
  refusedOf,
  type TeamMember,
  type TypedQuestion,
} from "@jovi/shared";
import { personName, t } from "../../i18n";

type Call = ApiClient["call"];

const MIN_PERCENT = 0;
const MAX_PERCENT = 100;
/** The own share line names this many techs, then "+N more". */
const NAMED_TECHS = 3;
export type JobTypesLoad =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "offline" }
  /** An answer to keep, so the old rows don't come back (B476). */
  | ({ status: "refused" } & Refused)
  | { status: "loaded"; percents: JobTypePercent[]; jobTypes: JobType[] };

const offline = (answer: ApiResult<unknown>) =>
  !answer.ok && answer.error.code === "service_unavailable";

/** Both list reads: the percents give the rows and their order, the job types the prices. */
export async function readJobTypes(deps: {
  call: Call;
  businessId: string;
}): Promise<JobTypesLoad> {
  const query = { businessId: deps.businessId };
  const [percents, types] = await Promise.all([
    deps.call(listJobTypePercents, { query }),
    deps.call(listJobTypes, { query }),
  ]);
  if (percents.ok && types.ok) {
    return { status: "loaded", percents: percents.value.percents, jobTypes: types.value.jobTypes };
  }
  const refused = refusedOf(percents) ?? refusedOf(types);
  if (refused) return { status: "refused", ...refused };
  return offline(percents) || offline(types) ? { status: "offline" } : { status: "failed" };
}

export interface JobTypeRow {
  jobTypeId: string;
  name: string;
  /** "$150–$250 · tech's own share"; no price range: the share part only. */
  line: string;
  techPercent: number | null;
}

export type JobTypesView =
  | { kind: "loading"; title: string }
  | { kind: "error"; title: string; body: string; action: string }
  | { kind: "offline"; title: string; body: string; action: string }
  | { kind: "empty"; title: string; body: string }
  | { kind: "list"; title: string; rows: JobTypeRow[] };

/** "tech's own share" for null, else "tech share 40%" (0 is a percent too). */
export const shareText = (techPercent: number | null) =>
  techPercent === null
    ? t("businessSettings.jobTypes.ownShare")
    : t("businessSettings.jobTypes.share", { percent: techPercent });

function priceRange(type: JobType | undefined): string | null {
  const min = type?.priceMinCents ?? null;
  const max = type?.priceMaxCents ?? null;
  if (min === null && max === null) return null;
  if (max === null) return t("businessSettings.jobTypes.priceFrom", { price: priceText(min) });
  if (min === null) return t("businessSettings.jobTypes.priceUpTo", { price: priceText(max) });
  if (min === max) return priceText(min);
  return t("businessSettings.jobTypes.range", { min: priceText(min), max: priceText(max) });
}

/** The screen's state, or its rows in the percents list's order. */
export function jobTypesView(load: JobTypesLoad): JobTypesView {
  if (load.status === "loading") {
    return { kind: "loading", title: t("businessSettings.jobTypes.loading") };
  }
  if (load.status !== "loaded") {
    const key = load.status === "offline" ? "offline" : "failed";
    return {
      kind: key === "failed" ? "error" : "offline",
      title: t(`businessSettings.jobTypes.${key}.title`),
      body: t(`businessSettings.jobTypes.${key}.body`),
      action: t("businessSettings.jobTypes.retry"),
    };
  }
  if (load.percents.length === 0) {
    return {
      kind: "empty",
      title: t("businessSettings.jobTypes.empty.title"),
      body: t("businessSettings.jobTypes.empty.body"),
    };
  }
  const types = new Map(load.jobTypes.map((type) => [type.id, type]));
  return {
    kind: "list",
    title: t("businessSettings.jobTypes.title"),
    rows: load.percents.map((one) => {
      const range = priceRange(types.get(one.jobTypeId));
      const share = shareText(one.techPercent);
      return {
        jobTypeId: one.jobTypeId,
        name: one.name,
        line: range === null ? share : t("businessSettings.jobTypes.line", { range, share }),
        techPercent: one.techPercent,
      };
    }),
  };
}

export interface ShareSheetRead {
  /** null: the members read failed; the own share choice then has no detail. */
  members: TeamMember[] | null;
  /** null: the split read failed; Custom then starts at DEFAULT_TECH_PERCENT. */
  businessDefault: number | null;
}

/** The sheet's two reads: the techs for the own share line, the business default for Custom. */
export async function readShareSheet(deps: {
  call: Call;
  businessId: string;
}): Promise<ShareSheetRead> {
  const [members, split] = await Promise.all([
    deps.call(listMembers, { query: { businessId: deps.businessId } }),
    deps.call(getBusinessSplit, { params: { businessId: deps.businessId } }),
  ]);
  return {
    members: members.ok ? members.value.members : null,
    businessDefault: split.ok ? split.value.split.defaultTechPercent : null,
  };
}

/** own: no job type percent, each tech's own share counts. */
export type JobTypePick = { kind: "own" } | CustomPick;
type CustomPick = { kind: "custom"; percent: number };

/** The saved value as a pick: the sheet opens on it. */
export const startPick = (techPercent: number | null): JobTypePick =>
  techPercent === null ? { kind: "own" } : { kind: "custom", percent: techPercent };

/** Custom starts at the saved percent, else the business default, else DEFAULT_TECH_PERCENT. */
export const customPick = (
  techPercent: number | null,
  businessDefault: number | null,
): CustomPick => ({
  kind: "custom",
  percent: techPercent ?? businessDefault ?? DEFAULT_TECH_PERCENT,
});

/** The stepper: one percent at a time, never below 0 or above 100. */
export function stepPick(pick: JobTypePick, step: 1 | -1): JobTypePick {
  if (pick.kind === "own") return pick;
  return {
    kind: "custom",
    percent: Math.min(MAX_PERCENT, Math.max(MIN_PERCENT, pick.percent + step)),
  };
}

/** "Dani 35% · Mike 35% · Carlos 40% · +2 more": active techs who take jobs, in API order. An owner has no split (B710). */
function techsLine(members: TeamMember[] | null): string | null {
  if (members === null) return null;
  const techs = members.filter((one) => one.active && one.takesJobs && one.roleKey !== "owner");
  if (techs.length === 0) return t("businessSettings.share.noTechs");
  const named = techs
    .slice(0, NAMED_TECHS)
    .map((one) =>
      t("businessSettings.share.tech", { name: personName(one.name), percent: one.percentInUse }),
    );
  const rest = techs.length - named.length;
  return [
    ...named,
    ...(rest > 0 ? [t("businessSettings.share.others", { count: rest })] : []),
  ].join(t("businessSettings.share.joiner"));
}

export interface JobTypeShareSheet {
  ownChoice: { label: string; detail: string | null; picked: boolean };
  customChoice: {
    label: string;
    hint: string;
    picked: boolean;
    percent: number;
    less: string;
    more: string;
  };
}

/** The sheet's share for a pick. */
export function jobTypeShareSheet(
  saved: ShareSheetRead & { techPercent: number | null },
  pick: JobTypePick,
): JobTypeShareSheet {
  const custom =
    pick.kind === "custom" ? pick : customPick(saved.techPercent, saved.businessDefault);
  return {
    ownChoice: {
      label: t("businessSettings.share.own"),
      detail: techsLine(saved.members),
      picked: pick.kind === "own",
    },
    customChoice: {
      label: t("businessSettings.share.custom"),
      hint: t("businessSettings.share.customHint"),
      picked: pick.kind === "custom",
      percent: custom.percent,
      less: t("businessSettings.share.less"),
      more: t("businessSettings.share.more"),
    },
  };
}

/** The words under a field, or of a save that failed. */
export const codeText = (code: JobTypeLineCode | JobTypeFailure): string =>
  t(`businessSettings.jobType.${code}`, { max: formatMoney(MAX_QUOTED_PRICE_CENTS as Cents) });

/** A question's row says how it is answered: "Text · Required". */
export const questionLine = ({ type, options, required }: TypedQuestion): string =>
  t("businessSettings.jobType.questionLine", {
    answer: t(`businessSettings.jobType.answer.${type}`, { options: (options ?? []).join(", ") }),
    need: t(`businessSettings.jobType.${required ? "required" : "optional"}`),
  });

/** What the question before Stop offering says. */
export const stopBody = ({ fields }: JobType): string =>
  [
    t("businessSettings.jobType.stopBody"),
    t("businessSettings.jobType.stopAgain"),
    ...(fields.length > 0 ? [t("businessSettings.jobType.stopFields")] : []),
  ].join(" ");
