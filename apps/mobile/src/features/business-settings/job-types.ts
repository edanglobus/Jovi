// Job types and their tech share (B299, design 252:9257 and 252:9341): the Me row, the rows,
// the sheet's words, the pick and the save. The API decides; this words it and sends
// setJobTypePercent. Spec: agent-os/specs/2026-12-21-0230-job-type-tech-share-phone
import {
  type ApiClient,
  type ApiResult,
  type Cents,
  DEFAULT_TECH_PERCENT,
  formatMoney,
  getBusinessSplit,
  type JobType,
  type JobTypePercent,
  listJobTypePercents,
  listJobTypes,
  listMembers,
  setJobTypePercent,
  type TeamMember,
} from "@jovi/shared";
import { personName, t } from "../../i18n";

type Call = ApiClient["call"];

const LOCALE = "en-US";
const MIN_PERCENT = 0;
const MAX_PERCENT = 100;
/** The own share line names this many techs, then "+N more". */
const NAMED_TECHS = 3;
/** Who may set split percents (product-spec 8.6). Display only: the API checks. */
const SETS_PERCENTS = "team.manage";

/** The Me tab's "Job types" row: the first business, by id, where the token gives team.manage. */
export function jobTypesEntry(
  businesses: Readonly<Record<string, readonly string[]>>,
): { label: string; href: `/job-types/${string}` } | null {
  const [businessId] = Object.keys(businesses)
    .filter((id) => businesses[id]?.includes(SETS_PERCENTS))
    .sort();
  if (businessId === undefined) return null;
  return { label: t("businessSettings.jobTypes.title"), href: `/job-types/${businessId}` };
}

export type JobTypesLoad =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "offline" }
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

const wholeMoney = (cents: number) =>
  formatMoney(cents as Cents, LOCALE, "USD", { trimZeroCents: true });

function priceRange(type: JobType | undefined): string | null {
  if (!type || type.priceMinCents === null || type.priceMaxCents === null) return null;
  return t("businessSettings.jobTypes.range", {
    min: wholeMoney(type.priceMinCents),
    max: wholeMoney(type.priceMaxCents),
  });
}

/** The screen's state, or its rows in the percents list's order. */
export function jobTypesView(load: JobTypesLoad): JobTypesView {
  if (load.status === "loading") {
    return { kind: "loading", title: t("businessSettings.jobTypes.loading") };
  }
  if (load.status === "failed" || load.status === "offline") {
    const key = load.status === "failed" ? "failed" : "offline";
    return {
      kind: load.status === "failed" ? "error" : "offline",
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

/** What setJobTypePercent saves for a pick. */
const savedValue = (pick: JobTypePick): number | null =>
  pick.kind === "own" ? null : pick.percent;

/** "Dani 35% · Mike 35% · Carlos 40% · +2 more": active techs who take jobs, in API order. */
function techsLine(members: TeamMember[] | null): string | null {
  if (members === null) return null;
  const techs = members.filter((one) => one.active && one.takesJobs);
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
  title: string;
  body: string;
  ownChoice: { label: string; detail: string | null; picked: boolean };
  customChoice: {
    label: string;
    hint: string;
    picked: boolean;
    percent: number;
    less: string;
    more: string;
  };
  save: { label: string; on: boolean };
}

/** The sheet for a pick; Save share is on only when the pick differs from the saved value. */
export function jobTypeShareSheet(
  saved: ShareSheetRead & { techPercent: number | null },
  pick: JobTypePick,
): JobTypeShareSheet {
  const custom =
    pick.kind === "custom" ? pick : customPick(saved.techPercent, saved.businessDefault);
  return {
    title: t("businessSettings.share.title"),
    body: t("businessSettings.share.body"),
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
    save: { label: t("businessSettings.share.save"), on: savedValue(pick) !== saved.techPercent },
  };
}

export type JobTypeSaveOutcome =
  | { kind: "saved"; closes: true; row: string }
  /** 404: the job type was archived or replaced meanwhile; the screen shows the text. */
  | { kind: "changed"; closes: true; text: string }
  | { kind: "offline" | "failed"; closes: false; pick: JobTypePick; text: string };

/**
 * Sends the pick. Saved or 404: the list reads reload and the sheet closes. Offline or another
 * failure: the pick stays to send again. `reload` reads both lists again.
 */
export async function saveJobTypeShare(deps: {
  call: Call;
  businessId: string;
  jobTypeId: string;
  pick: JobTypePick;
  reload: () => Promise<void>;
}): Promise<JobTypeSaveOutcome> {
  const answer = await deps.call(setJobTypePercent, {
    params: { jobTypeId: deps.jobTypeId },
    body: { businessId: deps.businessId, techPercent: savedValue(deps.pick) },
  });
  if (answer.ok) {
    await deps.reload();
    return { kind: "saved", closes: true, row: shareText(answer.value.percent.techPercent) };
  }
  if (answer.error.code === "not_found") {
    await deps.reload();
    return { kind: "changed", closes: true, text: t("businessSettings.share.changed") };
  }
  const away = answer.error.code === "service_unavailable";
  return {
    kind: away ? "offline" : "failed",
    closes: false,
    pick: deps.pick,
    text: away ? t("businessSettings.share.offline") : t("businessSettings.share.failed"),
  };
}
