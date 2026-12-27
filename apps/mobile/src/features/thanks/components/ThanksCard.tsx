// "Nice work" on a done job (B867, human-touches 3-nice-work): one press or own words to its tech, then what
// was said and whether they read it. Spec: agent-os/specs/2026-12-27-1520-nice-work
import { DEFAULT_LOCALE, firstNameOf, formatDate, type JobThanks, MAX_THANKS } from "@jovi/shared";
import { Button, FormNote, GroupCard, InfoRow, Input, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { useGiveThanks } from "../hooks/use-give-thanks";

type Give = ReturnType<typeof useGiveThanks>;

export function ThanksCard({
  businessId,
  jobId,
  techName,
  thanks,
  timeZone,
}: {
  businessId: string;
  jobId: string;
  techName: string | null;
  thanks: JobThanks;
  timeZone: string;
}) {
  const give = useGiveThanks(businessId, jobId);
  const name = firstNameOf(techName) || t("thanks.noName");
  const sent =
    thanks.sent ?? (give.sent && { ...give.sent, seenAt: null, isMine: true, byName: null });
  if (sent) {
    return (
      <GroupCard
        title={sentTitle(sent, name)}
        note={t(sent.seenAt ? "thanks.read" : "thanks.notRead", { name })}
      >
        <InfoRow
          icon="message"
          label={formatDate(sent.at, { locale: DEFAULT_LOCALE, timeZone })}
          value={t("thanks.quote", { text: sent.text ?? t("thanks.plain") })}
        />
      </GroupCard>
    );
  }
  const count = thanks.jobsDone;
  return (
    <GroupCard
      title={count ? t("thanks.milestone", { name, count }) : t("thanks.title", { name })}
      line={t("thanks.line", { name })}
    >
      <View style={styles.room}>
        {give.isWriting ? <Words give={give} name={name} /> : <Choices give={give} name={name} />}
        {give.hasFailed ? <FormNote tone="error">{t("thanks.failed")}</FormNote> : null}
      </View>
    </GroupCard>
  );
}

function Choices({ give, name }: { give: Give; name: string }) {
  return (
    <View style={styles.pair}>
      <View style={styles.half}>
        <Button loading={give.isSending} onPress={give.onNiceWork}>
          {t("thanks.plain")}
        </Button>
      </View>
      <View style={styles.half}>
        <Button variant="secondary" disabled={give.isSending} onPress={give.onWrite}>
          {t("thanks.write", { name })}
        </Button>
      </View>
    </View>
  );
}

function Words({ give, name }: { give: Give; name: string }) {
  return (
    <>
      <Input
        label={t("thanks.field", { name })}
        placeholder={t("thanks.placeholder")}
        value={give.words}
        onChangeText={give.onWords}
        maxLength={MAX_THANKS}
        multiline
        autoFocus
        disabled={give.isSending}
      />
      <View style={styles.pair}>
        <View style={styles.half}>
          <Button loading={give.isSending} disabled={!give.canSend} onPress={give.onSend}>
            {t("thanks.send")}
          </Button>
        </View>
        <Button variant="secondary" disabled={give.isSending} onPress={give.onBack}>
          {t("thanks.back")}
        </Button>
      </View>
    </>
  );
}

function sentTitle(sent: { isMine: boolean; byName: string | null }, name: string): string {
  if (sent.isMine) return t("thanks.youTold", { name });
  return sent.byName
    ? t("thanks.someoneTold", { by: firstNameOf(sent.byName), name })
    : t("thanks.told", { name });
}

const styles = StyleSheet.create({
  room: { gap: space.md, padding: space.lg },
  // Large text: the second button goes under the first.
  pair: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  half: { flexGrow: 1, flexBasis: 128 },
});
