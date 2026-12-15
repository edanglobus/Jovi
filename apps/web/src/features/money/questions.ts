// Open fix requests on the owner's Money page (B196, design payroll-dispute-drawer): the line
// under the header, the "(disputed)" rows and the questions drawer's words. The API decides
// which asks show (B69); this only counts, groups and words them.
// Spec: agent-os/specs/2026-12-15-1445-fix-requests-web
import { DEFAULT_LOCALE, type FixRequest, formatDate } from "@jovi/shared";
import { t } from "../../i18n";
import { techName } from "./money";

/** Open asks per page; Show more adds the next. */
export const FIX_REQUESTS_PAGE_SIZE = 20;

/** "1 question from a technician"; "20+ ..." when the API has more. Null when none. */
export function questionsLine(count: number, more: boolean): string | null {
  if (count === 0) return null;
  return more ? t("money.questions.lineMore", { count }) : t("money.questions.line", { count });
}

/** Techs with at least one open ask. */
export const disputedIds = (asks: readonly FixRequest[]): Set<string> =>
  new Set(asks.map((one) => one.techId));

/** "Naomi (disputed)" for a tech with an open ask, else the name. */
export const rowName = (name: string, disputed: boolean): string =>
  disputed ? t("money.questions.disputed", { name }) : name;

/** One tech's name when every ask is theirs, else null. */
function onlyTech(asks: readonly FixRequest[]): string | null {
  const [first] = asks;
  if (!first || asks.some((one) => one.techId !== first.techId)) return null;
  return techName(first.techName);
}

/** The drawer title, and whether each ask shows its tech's name (asks from many techs). */
export function questionsTitle(asks: readonly FixRequest[]): { title: string; names: boolean } {
  const name = onlyTech(asks);
  if (name === null) return { title: t("money.questions.titleMany"), names: true };
  return {
    title: t(asks.length === 1 ? "money.questions.titleOne" : "money.questions.titleTech", {
      name,
    }),
    names: false,
  };
}

export type AskBlock = {
  id: string;
  name: string;
  detail: string;
  /** The tech's note in quotes, or "No note". Plain text, never HTML. */
  note: string;
  reason: string;
};

/** One ask as the drawer shows it, dated when asked, in the business zone. */
export const askBlock = (ask: FixRequest, timeZone: string): AskBlock => ({
  id: ask.id,
  name: techName(ask.techName),
  detail: t("money.questions.detail", {
    number: String(ask.jobNumber),
    type: ask.jobTypeName,
    date: formatDate(ask.createdAt, { locale: DEFAULT_LOCALE, timeZone, show: "date" }),
  }),
  note: ask.note ? t("money.questions.quote", { note: ask.note }) : t("money.questions.noNote"),
  reason: t("money.questions.reason", {
    reason: t(`money.questions.reason.${ask.reason}`),
  }),
});

export type QuestionsDrawerState = "loading" | "error" | "empty" | "ready";

/** What the open questions drawer shows; never nothing (B214). Held asks stay while a read runs. */
export function questionsDrawerState(
  view: { asks: readonly FixRequest[] | undefined; failed: boolean },
  timeZone: string | null,
): QuestionsDrawerState {
  if (view.failed) return "error";
  if (!view.asks || timeZone === null) return "loading";
  return view.asks.length === 0 ? "empty" : "ready";
}
