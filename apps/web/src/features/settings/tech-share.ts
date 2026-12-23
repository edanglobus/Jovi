// The Tech share and Team rows (B474), plain so they are tested without a browser. It is money: a tech
// with their own share keeps it when the default changes, so the rows always say who.
import {
  type Cents,
  DEFAULT_LOCALE,
  EXAMPLE_JOB,
  exampleSplit,
  formatMoney,
  type PendingInvite,
  type TeamMember,
} from "@jovi/shared";
import { t } from "../../i18n";
import { phoneText } from "../ui";

/** How far − and + move the share. Any whole percent can be typed. */
export const SHARE_STEP = 5;

/** "45" -> 45; anything but a whole percent 0 to 100 -> null. */
export function shareOf(text: string): number | null {
  const typed = text.trim();
  return /^\d{1,3}$/.test(typed) && Number(typed) <= 100 ? Number(typed) : null;
}

const activeTechs = (members: readonly TeamMember[]) =>
  members.filter((member) => member.active && !member.manages);

/** Active techs with their own share, also one equal to the default: it stays when the default moves. */
const setShares = (members: readonly TeamMember[]): { name: string; percent: number }[] =>
  activeTechs(members).flatMap(({ name, phone, techPercent }) =>
    techPercent === null
      ? []
      : [{ name: name || phoneText(phone) || t("settings.share.unnamed"), percent: techPercent }],
  );

/** The closed row's second line. No team read: nothing, never that no one has a set share. */
export function setSharesText(members: readonly TeamMember[] | undefined): string | undefined {
  const own = setShares(members ?? []);
  const [first] = own;
  if (!first) return undefined;
  return own.length === 1
    ? t("settings.share.oneSet", first)
    : t("settings.share.manySet", { count: own.length });
}

/** An owner can take jobs too, and gets the default at close until they have a percent of their own. */
const ownerFollows = (members: readonly TeamMember[]) =>
  members.some((one) => one.active && one.manages && one.takesJobs && one.techPercent === null);

function countsAndKeeps(members: readonly TeamMember[] | undefined): string {
  if (!members) return `${t("settings.share.fromNowOn")} ${t("settings.share.unknown")}`;
  const own = setShares(members);
  const [first] = own;
  if (!first) return t("settings.share.fromNowOn");
  const isEveryTechSet = own.length === activeTechs(members).length;
  const counts = !isEveryTechSet
    ? t("settings.share.fromNowOn")
    : ownerFollows(members)
      ? t("settings.share.newInvitesAndOwner")
      : t("settings.share.newInvites");
  const keeps =
    own.length === 1
      ? t("settings.share.oneKeeps", first)
      : t("settings.share.manyKeep", {
          names: own.map((one) => t("settings.share.nameAndPercent", one)).join(", "),
        });
  return `${counts} ${keeps}`;
}

/** Whose pay a new default changes, and what keeps its own share (`pickSplitPercent` in the API). */
export const shareCountsText = (members: readonly TeamMember[] | undefined): string =>
  `${countsAndKeeps(members)} ${t("settings.share.jobsKeep")}`;

const money = (cents: Cents) => formatMoney(cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true });

export const exampleTotal = (): string => money(EXAMPLE_JOB.amount);

export const exampleTitle = (): string =>
  t("settings.share.example", { amount: exampleTotal(), parts: money(EXAMPLE_JOB.partsCents) });

/** "Your tech gets $117, you keep $143. Today it is $91 and $169." Today only when it changes. */
export function exampleText(percent: number, saved: number): string {
  const words = (one: number) => {
    const { techShare, businessKeeps } = exampleSplit(one);
    return { tech: money(techShare), business: money(businessKeeps) };
  };
  const gets = t("settings.share.gets", words(percent));
  return percent === saved ? gets : `${gets} ${t("settings.share.today", words(saved))}`;
}

/** "3 techs, 1 invite waiting". An expired invite waits for no one: its link no longer works. */
export function teamText(
  members: readonly TeamMember[],
  invites: readonly PendingInvite[],
): string {
  const count = activeTechs(members).length;
  const techs = t("settings.team.techs", { count });
  const live = invites.filter((invite) => !invite.expired).length;
  const waiting = t("settings.team.invites", { count: live });
  if (live === 0) return count === 0 ? t("settings.team.none") : techs;
  return count === 0 ? waiting : t("settings.team.both", { techs, invites: waiting });
}
