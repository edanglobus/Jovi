// "How can we help?" (B328, design v0-release/phone-help): Email us when there is an address, and
// Send feedback, which opens its form in the same card.
import { Button, Card, colors, FormNote, Input, space, textStyles } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { HelpView } from "../help";

type Feedback = NonNullable<HelpView["feedback"]>;

function FeedbackForm({
  feedback,
  onText,
  onSend,
}: {
  feedback: Feedback;
  onText: (text: string) => void;
  onSend: () => void;
}) {
  return (
    <View style={styles.form}>
      <Input
        label={t("me.help.feedback")}
        hideLabel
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
      <Button size="md" disabled={!feedback.canSend} loading={feedback.busy} onPress={onSend}>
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
  const [isWriting, setWriting] = useState(false);
  if (!email && !feedback) return null;
  return (
    <Card>
      <View style={styles.content}>
        <View style={styles.words}>
          <Text accessibilityRole="header" style={styles.heading}>
            {t("me.help.heading")}
          </Text>
          {/* As text too: a phone may have no email app. */}
          {email ? (
            <Text selectable style={styles.address}>
              {email.address}
            </Text>
          ) : null}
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
        {email?.failed ? <FormNote tone="error">{email.failed}</FormNote> : null}
        {feedback && isWriting ? (
          <FeedbackForm feedback={feedback} onText={onText} onSend={onSend} />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md },
  words: { gap: space.xs },
  heading: { ...textStyles.title2, color: colors.ink },
  address: { ...textStyles.subhead, color: colors.inkMuted },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  // Side by side; one under the other when large text leaves no room.
  button: { flexGrow: 1, flexBasis: 140 },
  form: { gap: space.md },
});
