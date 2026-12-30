// "Stuck? Ask me." (B328, B541, design v4/bax/phone-help): Email us when there is an address, and
// Send feedback, which opens its form in the same card.
import { tokens } from "@jovi/shared";
import { Button, Card, FormNote, Input, themed } from "@jovi/ui";
import { useState } from "react";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { Mascot } from "../../brand";
import type { HelpView } from "../help";

type Feedback = NonNullable<HelpView["feedback"]>;

export function FeedbackForm({
  feedback,
  onText,
  onSend,
}: {
  feedback: Feedback;
  onText: (text: string) => void;
  onSend: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.form}>
      <Input
        label={t("me.help.feedback")}
        hideLabel
        hint={t("me.help.goesWith")}
        multiline
        placeholder={t("me.help.placeholder")}
        value={feedback.text}
        onChangeText={onText}
        disabled={feedback.busy}
        {...(feedback.error ? { error: feedback.error } : {})}
      />
      {feedback.sent ? (
        <View>
          <FormNote announce>{feedback.sent}</FormNote>
          {feedback.needAnswer ? <FormNote>{feedback.needAnswer}</FormNote> : null}
        </View>
      ) : null}
      {feedback.text.trim() === "" && !feedback.sent ? (
        <FormNote>{t("me.help.writeFirst")}</FormNote>
      ) : null}
      <Button
        size="md"
        disabled={!feedback.canSend}
        loading={feedback.busy}
        loadingLabel={t("working.sending")}
        onPress={onSend}
      >
        {t("me.help.send")}
      </Button>
    </View>
  );
}

export function ContactCard({
  email,
  feedback,
  onEmail,
  onText,
  onSend,
}: Pick<HelpView, "email" | "feedback"> & {
  onEmail: () => void;
  onText: (text: string) => void;
  onSend: () => void;
}) {
  const styles = useStyles();
  const [isWriting, setWriting] = useState(false);
  if (!email && !feedback) return null;
  return (
    <Card>
      <View style={styles.content}>
        <View style={styles.head}>
          <Mascot pose="sticker" size={84} />
          <View style={styles.words}>
            <Text accessibilityRole="header" style={styles.heading}>
              {t("me.help.heading")}
            </Text>
            <Text style={styles.address}>{t("me.help.answer")}</Text>
          </View>
        </View>
        <View style={styles.buttons}>
          {email ? (
            <View style={styles.button}>
              <Button variant="secondary" size="md" icon="message" onPress={onEmail}>
                {email.button}
              </Button>
            </View>
          ) : null}
          {feedback ? (
            <View style={styles.button}>
              <Button
                variant="secondary"
                size="md"
                aria-expanded={isWriting}
                onPress={() => setWriting(!isWriting)}
              >
                {t("me.help.feedback")}
              </Button>
            </View>
          ) : null}
        </View>
        {/* As text too: a phone may have no email app. */}
        {email ? (
          <Text selectable style={styles.address}>
            {email.address}
          </Text>
        ) : null}
        {email?.failed ? <FormNote tone="error">{email.failed}</FormNote> : null}
        {feedback && isWriting ? (
          <FeedbackForm feedback={feedback} onText={onText} onSend={onSend} />
        ) : null}
      </View>
    </Card>
  );
}

const useStyles = themed((colors) => ({
  content: { gap: tokens.space[3] },
  head: { flexDirection: "row", alignItems: "center", gap: tokens.space[4] },
  words: { flex: 1, gap: tokens.space[1] },
  heading: { ...tokens.text.heading2, color: colors.text.primary },
  address: { ...tokens.text.bodySmall, color: colors.text.tertiary },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space[2] },
  // Side by side; one under the other when large text leaves no room.
  button: { flexGrow: 1, flexBasis: 140 },
  form: { gap: tokens.space[3] },
}));
