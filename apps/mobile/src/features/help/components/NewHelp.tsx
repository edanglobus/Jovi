// Help in the new look (B935, design/v4/servlex-look/8-the-business "Help"): the questions first, then a way to write.
import { tokens } from "@jovi/shared";
import { Card, DisclosureRow, FormNote, GroupCard, ListRow, themed } from "@jovi/ui";
import { useState } from "react";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { Mascot } from "../../brand";
import type { HelpView } from "../help";
import { FeedbackForm } from "./ContactCard";

type Props = Pick<HelpView, "questions" | "email" | "feedback"> & {
  onEmail: () => void;
  onText: (text: string) => void;
  onSend: () => void;
};

export function NewHelp({ questions, email, feedback, onEmail, onText, onSend }: Props) {
  const styles = useStyles();
  const [isWriting, setWriting] = useState(false);
  return (
    <>
      <View style={styles.head}>
        <View style={styles.words}>
          <Text accessibilityRole="header" style={styles.heading}>
            {t("me.help.need")}
          </Text>
          <Text style={styles.line}>{t("me.help.needLine")}</Text>
        </View>
        <Mascot pose="sticker" size={100} />
      </View>
      <GroupCard title={t("me.help.oftenAsk")}>
        {questions.map(({ key, question, answer }) => (
          <DisclosureRow key={key} question={question} answer={answer} />
        ))}
      </GroupCard>
      {email || feedback ? (
        <GroupCard title={t("me.help.somethingElse")}>
          {feedback ? (
            <ListRow
              icon="message"
              title={t("me.help.writeToUs")}
              line={t("me.help.weRead")}
              onPress={() => setWriting(!isWriting)}
            />
          ) : null}
          {email ? (
            <ListRow icon="mail" title={email.button} line={email.address} onPress={onEmail} />
          ) : null}
        </GroupCard>
      ) : null}
      {email?.failed ? <FormNote tone="error">{email.failed}</FormNote> : null}
      {feedback && isWriting ? (
        <Card>
          <FeedbackForm feedback={feedback} onText={onText} onSend={onSend} />
        </Card>
      ) : null}
    </>
  );
}

const useStyles = themed((colors) => ({
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.space[3],
    paddingHorizontal: tokens.space[1],
  },
  words: { flex: 1, gap: tokens.space[1] },
  heading: { ...tokens.text.heading2, color: colors.text.primary },
  line: { ...tokens.text.body, color: colors.text.tertiary },
}));
