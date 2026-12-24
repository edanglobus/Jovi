// The Tech share page (B476, design/v4/onboarding/phone-tech-share.png). It is money: a tech with their
// own share keeps it when the default changes (Edan, issue 771), so the page always says whose pay moves.
import {
  type Cents,
  DEFAULT_LOCALE,
  EXAMPLE_JOB,
  exampleSplit,
  formatMoney,
  shareFacts,
  shareOf,
  type TeamMember,
} from "@jovi/shared";
import { t } from "../../i18n";
import { phoneText } from "../team";

const money = (cents: Cents) => formatMoney(cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true });

type SetShare = ReturnType<typeof shareFacts>["setShares"][number];
const named = ({ name, phone, techPercent }: SetShare) => ({
  name: name || phoneText(phone) || t("businessSettings.techShare.unnamed"),
  percent: techPercent,
});

/** Under the title: "Of each job, after parts. Carlos has a set share, 40%." */
export function shareIntro(members: readonly TeamMember[] | null): string {
  const of = t("businessSettings.techShare.of");
  const { setShares } = shareFacts(members ?? []);
  const [first] = setShares;
  if (!first) return of;
  const set =
    setShares.length === 1
      ? t("businessSettings.techShare.oneSet", named(first))
      : t("businessSettings.techShare.manySet", { count: setShares.length });
  return `${of} ${set}`;
}

function countsAndKeeps(members: readonly TeamMember[] | null): string[] {
  const fromNowOn = t("businessSettings.techShare.fromNowOn");
  if (!members) return [fromNowOn, t("businessSettings.techShare.unknown")];
  const { setShares, everyTechSet, ownerFollows } = shareFacts(members);
  const [first] = setShares;
  if (!first) return [fromNowOn];
  const everyone = ownerFollows
    ? t("businessSettings.techShare.newInvitesAndOwner")
    : t("businessSettings.techShare.newInvites");
  const keeps =
    setShares.length === 1
      ? t("businessSettings.techShare.oneKeeps", named(first))
      : t("businessSettings.techShare.manyKeep", {
          names: setShares
            .map((one) => t("businessSettings.techShare.nameAndPercent", named(one)))
            .join(", "),
        });
  return [everyTechSet ? everyone : fromNowOn, keeps];
}

/** Whose pay a new default changes, and what keeps its own share. Null: the team is not read. */
export const shareNote = (members: readonly TeamMember[] | null): string =>
  [
    ...countsAndKeeps(members),
    t("businessSettings.techShare.closed"),
    t("businessSettings.techShare.jobsKeep"),
  ].join(" ");

export type SharePartKey = "parts" | "tech" | "business";

/** The example job at the typed percent; null while it is not a percent. */
export function shareExample(typed: string) {
  const percent = shareOf(typed);
  if (percent === null) return null;
  const { amount, partsCents } = EXAMPLE_JOB;
  const { techShare, businessKeeps } = exampleSplit(percent);
  const rest = money((amount - partsCents) as Cents);
  const cents: Record<SharePartKey, Cents> = {
    parts: partsCents,
    tech: techShare,
    business: businessKeeps,
  };
  const line = (key: SharePartKey, label: string) => ({ key, label, amount: money(cents[key]) });
  return {
    title: t("businessSettings.techShare.example", {
      amount: money(amount),
      parts: money(partsCents),
    }),
    bar: (["business", "tech", "parts"] as const)
      .map((key) => ({ key, cents: cents[key] }))
      .filter((part) => part.cents > 0),
    lines: [
      line("parts", t("businessSettings.techShare.parts")),
      line("tech", t("businessSettings.techShare.tech", { percent, rest })),
      line("business", t("businessSettings.techShare.business")),
    ],
  };
}
export type ShareExample = NonNullable<ReturnType<typeof shareExample>>;
