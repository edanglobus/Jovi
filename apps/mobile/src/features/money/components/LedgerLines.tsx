// The jobs behind a balance (F5, B91), newest first: what was paid, what the tech keeps, and the amount.
import { DEFAULT_LOCALE, tokens } from "@jovi/shared";
import { GroupCard, ListRow, LoadingRows, TextLink } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { ReadNote, useAppActive } from "../../shell";
import { useLedgerLines } from "../hooks/use-ledger-lines";
import { lineTap } from "../ledger-lines";
import { type LineLook, ledgerLine } from "../lines";

/** onAskFix: the tech's own page passes it, so a line with a job opens "Question a line" (B69). */
export function LedgerLines({
  businessId,
  techId,
  onAskFix,
  look,
}: {
  businessId: string;
  techId: string;
  onAskFix?: (jobId: string) => void;
  look: LineLook;
}) {
  // Draws again when the app comes to the front: after a trip the phone may be in another zone.
  useAppActive();
  const { query, view } = useLedgerLines(businessId, techId);
  const title = t("money.lines.title");
  if (view.state === "settled") return null;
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
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const canAsk = view.lines.some((entry) => lineTap(entry, onAskFix) !== undefined);
  const more = view.moreFailed ? t("money.retry") : t("money.lines.showMore");
  return (
    <>
      <GroupCard title={title} {...(canAsk && { note: t("money.lines.askHint") })}>
        {view.lines.map((entry) => {
          const line = ledgerLine(entry, { locale: DEFAULT_LOCALE, timeZone }, look);
          const tap = lineTap(entry, onAskFix);
          return (
            <ListRow
              key={entry.id}
              title={line.title}
              line={line.detail}
              amount={line.amount}
              {...(tap && { onPress: tap, accessibilityHint: t("money.question.title") })}
            />
          );
        })}
        {view.moreFailed || view.showMore ? (
          <View style={styles.more}>
            <TextLink
              disabled={query.isFetchingNextPage}
              onPress={() => void query.fetchNextPage()}
            >
              {more}
            </TextLink>
          </View>
        ) : null}
      </GroupCard>
      {view.moreFailed ? <ReadNote text={t("money.lines.moreFailed")} isError /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  more: { alignItems: "center", paddingVertical: tokens.space[3] },
});
