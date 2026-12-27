// Past job's Receipt card (B717): only for who may send it (display only: the API decides).
import { type JobDetail, type ReceiptView, receiptView } from "@jovi/shared";
import { Button, FormNote, GroupCard, Input, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useSendReceipt } from "../hooks/use-send-receipt";
import { receiptCard } from "../past-job-receipt";

type Place = { businessId: string; job: JobDetail; timeZone: string };

export function ReceiptCard(place: Place) {
  const actions = useSignedIn()?.businesses[place.businessId] ?? [];
  const receipt = receiptView(place.job, actions, new Date());
  return receipt ? <Card {...place} receipt={receipt} /> : null;
}

function Card({ businessId, job, timeZone, receipt }: Place & { receipt: ReceiptView }) {
  const { email, onEmail, sending, problem, onSend } = useSendReceipt(businessId, job.id);
  const card = receiptCard(receipt, timeZone);
  return (
    <GroupCard title={t("pastJob.receipt.title")}>
      <View style={styles.room}>
        {card.line ? (
          <FormNote tone={card.isError ? "error" : "neutral"}>{card.line}</FormNote>
        ) : null}
        {card.needsEmail ? (
          <Input
            label={t("pastJob.receipt.email")}
            hint={t("pastJob.receipt.emailHint")}
            placeholder={t("newJob.email.placeholder")}
            value={email}
            onChangeText={onEmail}
            {...(problem?.at === "field" && { error: problem.line })}
            disabled={sending}
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={254}
            ltr
          />
        ) : null}
        {problem?.at === "card" ? <FormNote tone="error">{problem.line}</FormNote> : null}
        {card.button ? (
          <Button variant="secondary" loading={sending} onPress={() => onSend(card.needsEmail)}>
            {card.button}
          </Button>
        ) : null}
      </View>
    </GroupCard>
  );
}

const styles = StyleSheet.create({ room: { gap: space.md, padding: space.lg } });
