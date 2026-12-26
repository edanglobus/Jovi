// One tech's page (B624): their share, location switch, days off and private notes. What it shows, what Save sends, and what a
// refusal means. The API decides; this asks and words it.
// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off
import {
  type ApiClient,
  type ApiResult,
  addTimeOff,
  DEFAULT_TECH_PERCENT,
  isGoneCode,
  removeTimeOff,
  setMemberLocation,
  setMemberNotes,
  setMemberPercent,
  type TeamMember,
  type TimeOff,
} from "@jovi/shared";
import { t } from "../../i18n";
import { firstName } from "./invite-view";

type Call = ApiClient["call"];

/** `percent`: the custom one; null until it was picked once. */
export interface TechForm {
  share: "follow" | "custom";
  percent: number | null;
  locationOn: boolean;
  notes: string;
}

export const techForm = ({ techPercent, locationOn, notes }: TeamMember): TechForm => ({
  share: techPercent === null ? "follow" : "custom",
  percent: techPercent,
  locationOn: locationOn === true,
  notes: notes ?? "",
});

const customPercent = ({ percent }: TechForm, defaultPercent: number | null) =>
  percent ?? defaultPercent ?? DEFAULT_TECH_PERCENT;

export const pickShare = (
  form: TechForm,
  share: TechForm["share"],
  defaultPercent: number | null,
): TechForm => ({
  ...form,
  share,
  percent: share === "custom" ? customPercent(form, defaultPercent) : form.percent,
});

export const stepTechShare = (
  form: TechForm,
  by: 1 | -1,
  defaultPercent: number | null,
): TechForm => ({
  ...form,
  percent: Math.min(100, Math.max(0, customPercent(form, defaultPercent) + by)),
});

/** null: they follow the business default. */
const savedShare = (form: TechForm) => (form.share === "follow" ? null : form.percent);

const changes = (member: TeamMember, form: TechForm) => ({
  share: savedShare(form) !== member.techPercent,
  locationOn: form.locationOn !== (member.locationOn === true),
  notes: form.notes.trim() !== (member.notes ?? ""),
});
export const isChanged = (member: TeamMember, form: TechForm): boolean =>
  Object.values(changes(member, form)).some(Boolean);

/** Why a call failed, for the person. `refused`: the access or the tech is gone, so the names go too. */
export type Failed = { kind: "refused" } | { kind: "failed"; text: string };

export function failedOf(answer: ApiResult<unknown>, name: string): Failed | null {
  if (answer.ok) return null;
  const { code } = answer.error;
  if (isGoneCode(code)) return { kind: "refused" };
  if (code === "time_off_overlaps") {
    return { kind: "failed", text: t("team.daysOff.overlap", { name }) };
  }
  const text = t(code === "service_unavailable" ? "team.tech.offline" : "team.tech.failed");
  return { kind: "failed", text };
}

/**
 * Sends what changed. `member` is the tech with what was saved, also when the second call failed: what
 * differs from it is what the next Save sends.
 */
export async function saveTech(options: {
  call: Call;
  businessId: string;
  member: TeamMember;
  form: TechForm;
}): Promise<{ failed: Failed | null; member: TeamMember }> {
  const { call, businessId, form } = options;
  let { member } = options;
  const { userId } = member;
  const changed = changes(member, form);
  if (changed.share) {
    const techPercent = savedShare(form);
    const answer = await call(setMemberPercent, { body: { businessId, userId, techPercent } });
    const failed = failedOf(answer, "");
    if (failed) return { failed, member };
    member = { ...member, techPercent };
  }
  if (changed.locationOn) {
    const { locationOn } = form;
    const answer = await call(setMemberLocation, { body: { businessId, userId, locationOn } });
    const failed = failedOf(answer, "");
    if (failed) return { failed, member };
    member = { ...member, locationOn };
  }
  if (changed.notes) {
    const answer = await call(setMemberNotes, { body: { businessId, userId, notes: form.notes } });
    const failed = failedOf(answer, "");
    if (failed) return { failed, member };
    member = { ...member, notes: form.notes.trim() || null };
  }
  return { failed: null, member };
}

export const shareView = (member: TeamMember, form: TechForm, defaultPercent: number | null) => ({
  label: t("team.invite.share"),
  follow: {
    label: t("team.invite.default"),
    detail:
      defaultPercent === null
        ? t("team.invite.defaultUnread")
        : t("team.invite.defaultOf", { percent: defaultPercent }),
    picked: form.share === "follow",
  },
  custom: {
    label: t("team.invite.customFor", {
      name: firstName(member.name ?? "") || t("team.invite.them"),
    }),
    hint: t("team.tech.closedKeep"),
    picked: form.share === "custom",
    percent: customPercent(form, defaultPercent),
    less: t("team.invite.less"),
    more: t("team.invite.more"),
  },
});

/** Null: they take no jobs, so there is nothing to share. */
export const locationView = (member: TeamMember, form: TechForm) =>
  member.takesJobs
    ? {
        title: t("team.location"),
        line: t("team.location.line", {
          name: firstName(member.name ?? "") || t("team.invite.them"),
        }),
        isOn: form.locationOn,
      }
    : null;

export type DaysForm = { id: string; firstDay: string; lastDay: string };

/** One day off is the usual start: the last day follows the first until it is later. */
export const withFirstDay = (form: DaysForm, id: string, firstDay: string): DaysForm => ({
  id,
  firstDay,
  lastDay: form.lastDay < firstDay ? firstDay : form.lastDay,
});

/** The text of what is wrong, else null. The picker can't go before the first day, so only the length is left. */
export const daysProblem = (form: DaysForm, userId: string): string | null =>
  addTimeOff.body.safeParse({ ...form, userId }).success ? null : t("team.daysOff.long");

/** The id is the form's, so a send again saves the days once. */
export const saveDaysOff = async (options: {
  call: Call;
  businessId: string;
  days: TimeOff;
  name: string;
}): Promise<Failed | null> =>
  failedOf(
    await options.call(addTimeOff, {
      params: { businessId: options.businessId },
      body: options.days,
    }),
    options.name,
  );

export const dropDaysOff = async (options: {
  call: Call;
  businessId: string;
  id: string;
}): Promise<Failed | null> =>
  failedOf(
    await options.call(removeTimeOff, {
      params: { businessId: options.businessId, timeOffId: options.id },
    }),
    "",
  );
