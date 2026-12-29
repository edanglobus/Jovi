// The jobs behind a balance in the new look (B912, design/v4/servlex-look "Tech, money" and "Settle up"):
// who took what, what the tech keeps, and the amount. ../lines.ts has the words.
import { DEFAULT_LOCALE, tokens } from "@jovi/shared";
import { GroupCard, JobRow, LoadingRows, TextLink } from "@jovi/ui";
import { View } from "react-native";
import { t } from "../../../i18n";
import { ReadNote, useAppActive } from "../../shell";
import { useLedgerLines } from "../hooks/use-ledger-lines";
import { explains, lineTap } from "../ledger-lines";
import { type WhyLook, whyLine } from "../lines";

export function WhyLines({
  businessId,
  techId,
  look,
  onAskFix,
  settles,
}: {
  businessId: string;
  techId: string;
  look: WhyLook;
  /** The tech's own page passes it, so a line with a job opens "Question a line" (B69). */
  onAskFix?: ((jobId: string) => void) | undefined;
  /** In the sheet, whose title says the amount: what the lines have to add up to, or none show. */
  settles?: number;
}) {
  // Draws again when the app comes to the front: after a trip the phone may be in another zone.
  useAppActive();
  const { query, view } = useLedgerLines(businessId, techId);
  if (view.state === "settled" || !explains(view, settles)) return null;
  if (view.state === "loading") {
    return (
      <GroupCard title={t("money.lines.loading")}>
        <LoadingRows />
      </GroupCard>
    );
  }
  if (view.state !== "ready") {
    return (
      <ReadNote
        text={t(`money.lines.${view.state}`)}
        isError={view.state === "failed"}
        retry={{ label: t("money.retry"), onPress: () => void query.refetch() }}
      />
    );
  }
  // The device zone until the business zone is on the device (as on the offer screens).
  const zone = {
    locale: DEFAULT_LOCALE,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  const canAsk = view.lines.some((entry) => lineTap(entry, onAskFix) !== undefined);
  const hasMore = view.moreFailed || view.showMore;
  return (
    <>
      <GroupCard
        {...(settles === undefined && {
          title: t("money.why.title"),
          titleStep: "needsTech" as const,
        })}
        {...(canAsk && { note: t("money.lines.askHint") })}
      >
        {view.lines.map((entry) => {
          const line = whyLine(entry, zone, look);
          return (
            <JobRow
              key={entry.id}
              title={line.title}
              line={line.detail}
              end={{ top: line.amount, ...(line.day && { under: line.day }) }}
              onPress={lineTap(entry, onAskFix)}
            />
          );
        })}
        {hasMore ? (
          <View style={{ alignItems: "center", paddingVertical: tokens.space[3] }}>
            <TextLink
              disabled={query.isFetchingNextPage}
              onPress={() => void query.fetchNextPage()}
            >
              {t(view.moreFailed ? "money.retry" : "money.lines.showMore")}
            </TextLink>
          </View>
        ) : null}
      </GroupCard>
      {view.moreFailed ? <ReadNote text={t("money.lines.moreFailed")} isError /> : null}
    </>
  );
}
