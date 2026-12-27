// "Nice work" on the tech's Today (B867, human-touches 3-nice-work): one at a time, until "Got it".
import { DEFAULT_LOCALE, formatDate, tokens } from "@jovi/shared";
import { Avatar, Button, Card, FormNote, space, themed } from "@jovi/ui";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { useMyThanks } from "../hooks/use-my-thanks";

export function MyThanks({ timeZone }: { timeZone: string }) {
  const styles = useStyles();
  const { first, more, isSending, hasFailed, onGotIt } = useMyThanks();
  if (!first) return null;
  const { byName, jobTypeName, jobNumber, jobsDone, text, at } = first;
  const job = jobTypeName
    ? t("thanks.job", { type: jobTypeName, number: jobNumber })
    : t("thanks.jobNumber", { number: jobNumber });
  const when = formatDate(at, { locale: DEFAULT_LOCALE, timeZone });
  return (
    <Card key={first.id}>
      <View style={styles.card}>
        <View style={styles.top}>
          {byName ? <Avatar name={byName} size="lg" aria-hidden /> : null}
          <View style={styles.words}>
            <Text style={styles.quiet}>
              {byName ? t("thanks.about", { name: byName, job }) : t("thanks.aboutJob", { job })}
            </Text>
            <Text style={styles.said}>{text ?? t("thanks.plain")}</Text>
            {jobsDone ? (
              <Text style={styles.count}>{t("thanks.myMilestone", { count: jobsDone })}</Text>
            ) : null}
            <Text style={styles.quiet}>
              {more > 0 ? t("thanks.whenMore", { when, count: more }) : when}
            </Text>
          </View>
        </View>
        {hasFailed ? <FormNote tone="error">{t("thanks.gotItFailed")}</FormNote> : null}
        <Button variant="secondary" loading={isSending} onPress={onGotIt}>
          {t("thanks.gotIt")}
        </Button>
      </View>
    </Card>
  );
}

const useStyles = themed((colors) => ({
  card: { gap: space.lg },
  top: { flexDirection: "row", gap: space.md },
  words: { flex: 1, minWidth: 0, gap: space.xs },
  quiet: { ...tokens.text.bodySmall, color: colors.text.tertiary },
  said: { ...tokens.text.heading2, color: colors.text.primary },
  count: { ...tokens.text.bodySmall, color: colors.text.primary },
}));
