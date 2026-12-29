// Me's row per business and the Business settings page (B476, design/v4/onboarding/phone-me.png and
// phone-business-settings.png): which rows show, their values, and what a failed read leaves.
// Spec: agent-os/specs/2026-12-24-0400-phone-business-settings
import {
  type BusinessDetails,
  type BusinessSplit,
  isRefused,
  type TeamMember,
  US_ZONES,
} from "@jovi/shared";
import { t } from "../../i18n";
import { inviteHref, phoneText, techCount } from "../team";
import type { JobTypesLoad } from "./job-types";
import { type Access, accessOf, type Businesses, type Read } from "./read";
import { dayName } from "./settle-up-day";

/** One row per business the person manages: the API's order, then the token's others by id. */
export function businessRows(
  businesses: Businesses,
  mine: readonly { id: string; name: string }[] | undefined,
) {
  const names = new Map((mine ?? []).map(({ id, name }) => [id, name]));
  const known = [...names.keys()];
  const others = Object.keys(businesses).filter((id) => !names.has(id));
  return [...known, ...others.sort()]
    .filter((id) => {
      const access = accessOf(id, businesses);
      return access.business || access.team;
    })
    .map((businessId, index) => ({
      businessId,
      name: names.get(businessId) ?? t("businessSettings.unnamed", { number: index + 1 }),
      line: t("businessSettings.line"),
      href: `/business/${businessId}` as const,
    }));
}

/** The pages under Business settings that edit one part each. */
export const EDIT_PARTS = ["contact", "address", "reviews", "share", "tax", "time-zone"] as const;
export type EditPart = (typeof EDIT_PARTS)[number];
export const isEditPart = (part: string): part is EditPart =>
  EDIT_PARTS.some((known) => known === part);

/** The zone's own city, not the business's: "Buenos Aires". */
export const zoneCity = (timeZone: string): string =>
  (timeZone.split("/").at(-1) ?? timeZone).replaceAll("_", " ");

const isUsZone = (timeZone: string): timeZone is keyof typeof US_ZONES => timeZone in US_ZONES;

/** "Central"; a zone outside the US list: its city. */
export const zoneName = (timeZone: string): string =>
  isUsZone(timeZone) ? t(`businessSettings.zone.${US_ZONES[timeZone]}`) : zoneCity(timeZone);

export interface BusinessReads {
  details: Read<BusinessDetails>;
  split: Read<BusinessSplit>;
  jobTypes: Read<JobTypesLoad>;
  team: Read<{ members: TeamMember[] }>;
}

/** The read's words; while it loads nothing. */
function wordsOf<T>({ data, errorCode }: Read<T>, words: (data: T) => string | null) {
  if (data !== undefined && !isRefused(data)) return words(data);
  return errorCode === null ? null : t("businessSettings.unread");
}

const setWords = (value: unknown, words: string | null) =>
  value === null ? t("businessSettings.notSet") : words;

const techsText = (members: readonly TeamMember[]): string =>
  techCount(members) ?? t("businessSettings.noTechs");

/** Who keeps the tax, in a row's few words and on its page. */
export const taxKeeper = (techSharesTax: boolean): string =>
  t(techSharesTax ? "businessSettings.tax.split" : "businessSettings.tax.business");

/** Every row there is; `needs` hides one, and its read is not asked then. */
function allParts(businessId: string, { details, split, jobTypes, team }: BusinessReads) {
  const page = (part: EditPart) => `/business/${businessId}/${part}` as const;
  return [
    {
      title: t("businessSettings.part.customers"),
      rows: [
        {
          label: t("businessSettings.contact.title"),
          value: wordsOf(details, () => null),
          href: page("contact"),
          needs: ["business"],
        },
        {
          label: t("businessSettings.address.title"),
          value: wordsOf(details, ({ address }) => setWords(address, null)),
          href: page("address"),
          needs: ["business"],
        },
        {
          label: t("businessSettings.reviews.title"),
          value: wordsOf(details, ({ googlePlace }) =>
            setWords(googlePlace, t("businessSettings.on")),
          ),
          href: page("reviews"),
          needs: ["business"],
        },
      ],
    },
    {
      title: t("businessSettings.part.work"),
      rows: [
        {
          label: t("businessSettings.row.jobTypes"),
          value: wordsOf(jobTypes, (load) =>
            load.status === "loaded" ? String(load.percents.length) : null,
          ),
          href: `/job-types/${businessId}` as const,
          needs: ["team"],
        },
        {
          label: t("businessSettings.techShare.title"),
          value: wordsOf(split, ({ defaultTechPercent }) =>
            t("businessSettings.percent", { percent: defaultTechPercent }),
          ),
          href: page("share"),
          needs: ["business", "team"],
        },
        {
          label: t("businessSettings.settleUp.title"),
          value: wordsOf(details, ({ settleUp }) => dayName(settleUp.weekday)),
          /** The Settle-up day sheet opens over this page. */
          href: null,
          needs: ["business"],
        },
        {
          label: t("businessSettings.tax.title"),
          value: wordsOf(details, ({ techSharesTax = false }) => taxKeeper(techSharesTax)),
          href: page("tax"),
          needs: ["business"],
        },
      ],
    },
    {
      title: t("businessSettings.part.people"),
      rows: [
        {
          label: t("team.title"),
          value: wordsOf(team, ({ members }) => techsText(members)),
          href: `/team/${businessId}` as const,
          needs: ["team"],
        },
        {
          label: t("team.invite.title"),
          value: null,
          href: inviteHref(businessId),
          needs: ["team"],
        },
      ],
    },
    {
      title: t("businessSettings.part.region"),
      rows: [
        {
          label: t("businessSettings.zone.title"),
          value: wordsOf(details, ({ timeZone }) => zoneName(timeZone)),
          href: page("time-zone"),
          needs: ["business"],
        },
      ],
    },
  ] satisfies { title: string; rows: { needs: (keyof Access)[]; [key: string]: unknown }[] }[];
}

/** What customers see is said under its name in the new look: the phone, the street, why reviews. */
function linesOf({ details: { data } }: BusinessReads): Partial<Record<string, string>> {
  if (data === undefined || isRefused(data)) return {};
  return {
    ...(data.phone && { [t("businessSettings.contact.title")]: phoneText(data.phone) }),
    ...(data.address && { [t("businessSettings.address.title")]: data.address.street }),
    [t("businessSettings.reviews.title")]: t("businessSettings.look.reviews"),
  };
}

export type BusinessPart = {
  title: string;
  rows: {
    label: string;
    line?: string | undefined;
    value: string | null;
    href: BusinessHref | null;
  }[];
};
type BusinessHref = Exclude<ReturnType<typeof allParts>[number]["rows"][number]["href"], null>;

/** The new look (B935): the zone stands with techs and money, as in the picture. */
export function businessLook(parts: readonly BusinessPart[], reads: BusinessReads): BusinessPart[] {
  const lines = linesOf(reads);
  const rowsOf = (part: "customers" | "work" | "people" | "region") =>
    parts.find(({ title }) => title === t(`businessSettings.part.${part}`))?.rows ?? [];
  return [
    {
      title: t("businessSettings.look.receipts"),
      rows: rowsOf("customers").map((row) => ({ ...row, line: lines[row.label] })),
    },
    { title: t("businessSettings.look.money"), rows: [...rowsOf("work"), ...rowsOf("region")] },
    { title: t("businessSettings.part.people"), rows: rowsOf("people") },
  ].filter(({ rows }) => rows.length > 0);
}

/** What was read stays through a failed read again, with a line. */
function staleLine(reads: Read<unknown>[]): string | null {
  const stale = reads.filter(({ data, errorCode }) => data !== undefined && errorCode !== null);
  if (stale.length === 0) return null;
  const isOffline = stale.some(({ errorCode }) => errorCode === "service_unavailable");
  return t(isOffline ? "businessSettings.offline" : "businessSettings.stale");
}

export const refusedView = () => ({
  kind: "refused" as const,
  text: t("businessSettings.refused"),
});

export function businessPage(options: {
  businessId: string;
  name: string | null;
  access: Access;
  reads: BusinessReads;
}) {
  const { businessId, name, access, reads } = options;
  const all: Read<unknown>[] = Object.values(reads);
  // One refusal is enough: the token is old, so what else it says may be too.
  if (!(access.business || access.team) || all.some(({ data }) => isRefused(data))) {
    return refusedView();
  }
  const { data: business } = reads.details;
  const hasFailed = all.some(({ data, errorCode }) => data === undefined && errorCode !== null);
  return {
    kind: "ready" as const,
    title: (business && !isRefused(business) ? business.name : name) ?? t("businessSettings.back"),
    offline: staleLine(all),
    retry: hasFailed ? t("businessSettings.retry") : null,
    parts: allParts(businessId, reads)
      .map(({ title, rows }) => ({
        title,
        rows: rows
          .filter(({ needs }) => needs.every((need) => access[need]))
          .map(({ label, value, href }) => ({ label, value, href })),
      }))
      .filter(({ rows }) => rows.length > 0),
  };
}
export type BusinessPage = ReturnType<typeof businessPage>;
export type BusinessPageRow = Extract<
  BusinessPage,
  { kind: "ready" }
>["parts"][number]["rows"][number];
