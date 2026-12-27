// The lines behind a balance, inside its card (F5, B91): kind, date, signed amount, newest
// first. Takes any techId so the owner's by-tech screen (B89) can reuse it.
import { DEFAULT_LOCALE } from "@jovi/shared";
import { LegacyButton as Button, PressArea, space, textStyles, themed } from "@jovi/ui";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { useAppActive } from "../../shell";
import { useLedgerLines } from "../hooks/use-ledger-lines";
import { lineTap } from "../ledger-lines";
import { ledgerLine, type OwnLook } from "../lines";

/**
 * onAskFix: the tech's own card passes it, so a line with a job opens "Question a line" (B69).
 * own: the reader is the tech, and who owes whom; without it the owner reads.
 */
export function LedgerLines({
  businessId,
  techId,
  onAskFix,
  own,
}: {
  businessId: string;
  techId: string;
  onAskFix?: (jobId: string) => void;
  own?: OwnLook;
}) {
  const styles = useStyles();
  // Draws again when the app comes to the front: after a trip the phone may be in another zone.
  useAppActive();
  const { query, view } = useLedgerLines(businessId, techId);
  if (view.state === "settled") return null;
  if (view.state === "loading") return <Text style={styles.muted}>{t("money.lines.loading")}</Text>;
  if (view.state !== "ready") {
    return (
      <>
        <Text style={styles.muted}>{t(`money.lines.${view.state}`)}</Text>
        <Button variant="tinted" label={t("money.retry")} onPress={() => void query.refetch()} />
      </>
    );
  }
  // The device zone until the business zone is on the device (as on the offer screens).
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return (
    <View style={styles.list}>
      {view.lines.map((entry) => {
        const line = ledgerLine(entry, { locale: DEFAULT_LOCALE, timeZone }, own);
        const tap = lineTap(entry, onAskFix);
        const words = (
          <>
            <View style={styles.words}>
              <Text style={styles.title}>{line.title}</Text>
              <Text style={styles.muted}>{line.detail}</Text>
            </View>
            <Text style={styles.amount}>{line.amount}</Text>
          </>
        );
        return tap ? (
          <PressArea
            key={entry.id}
            accessibilityRole="button"
            accessibilityHint={t("money.question.title")}
            onPress={tap}
            style={styles.row}
          >
            {words}
          </PressArea>
        ) : (
          <View key={entry.id} style={styles.row}>
            {words}
          </View>
        );
      })}
      {view.moreFailed ? (
        <>
          <Text style={styles.muted}>{t("money.lines.moreFailed")}</Text>
          <Button
            variant="tinted"
            label={t("money.retry")}
            onPress={() => void query.fetchNextPage()}
          />
        </>
      ) : view.showMore ? (
        <Button
          variant="tinted"
          label={t("money.lines.showMore")}
          disabled={query.isFetchingNextPage}
          onPress={() => void query.fetchNextPage()}
        />
      ) : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  list: {
    gap: space.md,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderColor: colors.legacy.separator,
  },
  // With large text the amount moves under the words, which would else break in the middle.
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: space.xs },
  title: { ...textStyles.body, color: colors.legacy.ink },
  amount: { ...textStyles.headline, marginStart: "auto", color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
