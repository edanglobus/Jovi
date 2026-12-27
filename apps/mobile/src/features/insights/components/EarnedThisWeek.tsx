// What a tech earned this week, first on their Money. ../week-earned.ts says what shows.
import { codeOf, tokens } from "@jovi/shared";
import { Card, themed } from "@jovi/ui";
import { useQuery } from "@tanstack/react-query";
import { Text } from "react-native";
import { t } from "../../../i18n";
import { api } from "../../auth";
import { useAppActive } from "../../shell";
import { useReadAgain } from "../hooks/use-read-again";
import { ownWeekOptions } from "../my-week";
import { weekEarned } from "../week-earned";

interface EarnedThisWeekProps {
  userId: string;
  businessId: string;
  /** "Business 1" when the person has more than one. */
  business: string | null;
}

export function EarnedThisWeek({ userId, businessId, business }: EarnedThisWeekProps) {
  const styles = useStyles();
  const isFront = useAppActive();
  const { data, error, isPending } = useQuery(
    ownWeekOptions({ call: api.call, userId, businessId, day: null, canOpen: true, isFront }),
  );
  useReadAgain(userId);
  const earned = weekEarned({ data, errorCode: error ? codeOf(error) : null, isPending });
  if (!earned) return null;
  const topic = t("myWeek.earnedThisWeek");
  return (
    <Card accessible>
      <Text style={styles.small}>
        {business === null ? topic : t("myWeek.earnedAt", { topic, business })}
      </Text>
      {earned.amount === null ? null : (
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>
          {earned.amount}
        </Text>
      )}
      <Text style={styles.small}>{earned.line}</Text>
    </Card>
  );
}

const useStyles = themed((colors) => ({
  small: { ...tokens.text.bodySmall, color: colors.text.tertiary },
  amount: { ...tokens.text.display, fontVariant: ["tabular-nums"], color: colors.money.positive },
}));
