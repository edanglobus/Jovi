// Mark paid in the new look (design/v4/servlex-look 9 "Closing a job", 32 "They paid me"): one question at a time, and a
// press is the answer. Who has the money is asked only when the tech may have it. Another price has its own page.
import { type PaymentMethod, pickMethod, pickPaidTo } from "@jovi/shared";
import { AnswerTiles, Button, FormNote, TextLink } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { useMarkJobPaid } from "../hooks/use-mark-job-paid";

/** The order of every question about paying. */
export const WAYS = ["cash", "card", "zelle", "check", "venmo"] as const;

interface PaidAskProps {
  paid: ReturnType<typeof useMarkJobPaid>;
  techName: string | null;
  asksWho: boolean;
  /** False on a saved list: the job may have changed since. */
  canSend: boolean;
  /** To the page with the price. */
  onMore: () => void;
}

export function PaidAsk({ paid, techName, asksWho, canSend, onMore }: PaidAskProps) {
  const { draft, busy, problem, asksParts } = paid;
  const [isWho, setIsWho] = useState(false);
  const isOff = busy || !canSend;
  const answer = (method: PaymentMethod) => {
    // A new answer asks again who has the money.
    const next = pickMethod({ ...draft, paidToByHand: false }, method);
    if (asksWho && next.paidTo === "tech") {
      paid.change(() => next);
      setIsWho(true);
    } else paid.onAnswer(next);
  };
  return (
    <>
      {problem ? (
        <FormNote announce tone="error">
          {problem}
        </FormNote>
      ) : null}
      {asksParts ? (
        <>
          <FormNote announce>{t("notPaid.partsCostMore")}</FormNote>
          <Button loading={busy} loadingLabel={t("working.saving")} onPress={paid.onSendAnyway}>
            {t("notPaid.sendAnyway")}
          </Button>
        </>
      ) : isWho ? (
        <WhoHasIt paid={paid} techName={techName} isOff={isOff} />
      ) : (
        <AnswerTiles
          label={t("close.method")}
          answers={WAYS.map((id) => ({ id, label: t(`close.method.${id}`) }))}
          disabled={isOff}
          working={busy ? draft.paymentMethod : null}
          onAnswer={answer}
        />
      )}
      <View style={styles.more}>
        {isWho && !asksParts ? (
          <TextLink disabled={busy} onPress={() => setIsWho(false)}>
            {t("close.ask.back")}
          </TextLink>
        ) : (
          <TextLink disabled={isOff} onPress={onMore}>
            {t("close.ask.different")}
          </TextLink>
        )}
      </View>
    </>
  );
}

function WhoHasIt({
  paid,
  techName,
  isOff,
}: Pick<PaidAskProps, "paid" | "techName"> & { isOff: boolean }) {
  const { draft, busy } = paid;
  const tech = techName ? t("close.owner.hasIt", { name: techName }) : t("close.paidTo.tech");
  return (
    <>
      <FormNote announce>{t("close.paidTo")}</FormNote>
      <AnswerTiles
        label={t("close.paidTo")}
        answers={[
          { id: "tech", label: tech },
          { id: "business", label: t("close.paidTo.business") },
        ]}
        disabled={isOff}
        working={busy ? draft.paidTo : null}
        onAnswer={(who) => paid.onAnswer(pickPaidTo(draft, who))}
      />
    </>
  );
}

const styles = StyleSheet.create({ more: { alignItems: "center" } });
