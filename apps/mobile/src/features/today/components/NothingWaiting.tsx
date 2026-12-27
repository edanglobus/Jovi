// A tech with nothing left today: what they earned so far, in place of an empty next job (B864). It
// never says the day is over: many work around the clock, and a new job takes its place.
import { type Cents, formatMoney, tokens } from "@jovi/shared";
import { Card, themed } from "@jovi/ui";
import { Text } from "react-native";
import { t } from "../../../i18n";
import type { EarnedToday } from "../../insights";

export function NothingWaiting({
  earned: { earningsCents, jobs },
  hasNextJob,
}: {
  earned: EarnedToday;
  /** One on a later day, which shows under this. */
  hasNextJob: boolean;
}) {
  const styles = useStyles();
  return (
    <Card accessible>
      <Text style={styles.title}>{t("today.nothingWaiting")}</Text>
      {hasNextJob ? null : <Text style={styles.small}>{t("techToday.emptyBody")}</Text>}
      <Text style={[styles.small, styles.topic]}>{t("today.earned")}</Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.amount, earningsCents > 0 && styles.earned]}
      >
        {formatMoney(earningsCents as Cents)}
      </Text>
      <Text style={styles.small}>
        {jobs.length === 0 ? t("today.noneClosed") : t("today.closedSoFar", { count: jobs.length })}
      </Text>
    </Card>
  );
}

const useStyles = themed((colors) => ({
  title: { ...tokens.text.title, color: colors.text.primary },
  small: { ...tokens.text.bodySmall, color: colors.text.tertiary },
  topic: { marginTop: tokens.space[3] },
  amount: { ...tokens.text.display, fontVariant: ["tabular-nums"], color: colors.text.primary },
  earned: { color: colors.money.positive },
}));
