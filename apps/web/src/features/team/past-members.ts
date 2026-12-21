// The Past members rows' words (B305, design 254:13008): techs who left on their own. The API
// decides who is listed and what is erased; this only shows.
// Spec: agent-os/specs/2026-12-21-0026-web-past-members-erase, B320 balance:
// agent-os/specs/2026-12-21-1427-web-past-member-balance
import { type Cents, DEFAULT_LOCALE, formatMoney, type PastMember } from "@jovi/shared";
import { t } from "../../i18n";
import { phoneText } from "../ui";

export type PastMemberRow = {
  key: string;
  /** The name, the phone for a nameless person, or "Removed person" once erased. */
  name: string;
  /** The line under the name; null when it would repeat the name or the person is erased. */
  phone: string | null;
  leftOn: string;
  stays: string;
  /** Erased: no Erase data button. */
  erased: boolean;
};

/** "Dec 3" in the business time zone. */
const shortDate = (at: string, timeZone: string): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone, month: "short", day: "numeric" }).format(
    new Date(at),
  );

/** Job count plus who owes whom, as Money (below 0 the person owes the business). */
function staysText(jobs: string, balanceCents: number | null): string {
  if (balanceCents === null) return jobs;
  if (balanceCents === 0) return t("team.past.settled", { jobs });
  const amount = formatMoney(Math.abs(balanceCents) as Cents);
  return t(balanceCents < 0 ? "team.past.owes" : "team.past.youOwe", { jobs, amount });
}

export function pastMemberRow(member: PastMember, timeZone: string): PastMemberRow {
  const jobs = t("team.past.jobs", { count: member.jobs });
  const leftOn = t("team.past.left", { date: shortDate(member.leftAt, timeZone) });
  if (member.erasedAt !== null) {
    return {
      key: member.userId,
      name: t("person.removed"),
      phone: null,
      leftOn,
      stays: t("team.past.erasedJobs", { jobs, date: shortDate(member.erasedAt, timeZone) }),
      erased: true,
    };
  }
  const phone = member.phone === null ? null : phoneText(member.phone);
  return {
    key: member.userId,
    name: member.name ?? phone ?? t("person.removed"),
    phone: member.name === null ? null : phone,
    leftOn,
    stays: staysText(jobs, member.balanceCents),
    erased: false,
  };
}
