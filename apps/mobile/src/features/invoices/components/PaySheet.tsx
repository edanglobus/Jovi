// "How did Sarah pay $469.81?" (B936, design/v4/servlex-look 32, "They paid me"): a press on how is the answer.
import type { PaymentMethod } from "@jovi/shared";
import { AnswerTiles, FormNote } from "@jovi/ui";
import { t } from "../../../i18n";
import { BottomSheet } from "../../shell";
import { payAsk } from "../invoice-look";

/** The order of every question about paying. */
const WAYS = ["cash", "card", "zelle", "check", "venmo"] as const satisfies PaymentMethod[];

export function PaySheet({
  name,
  totalCents,
  problem,
  isBusy,
  canSend = true,
  working,
  onAnswer,
  onClose,
}: {
  name?: string | null | undefined;
  totalCents: number;
  /** Why the last press did not go through; it stays open. */
  problem: string | null;
  isBusy: boolean;
  /** False on a saved list: the invoice may have changed since. */
  canSend?: boolean;
  /** The answer on its way. */
  working: string | null;
  onAnswer: (way: PaymentMethod) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet
      title={payAsk(name, totalCents)}
      line={t("invoices.look.payLine")}
      closeLabel={t("priced.cancel")}
      isBusy={isBusy}
      onClose={onClose}
    >
      {problem ? (
        <FormNote announce tone="error">
          {problem}
        </FormNote>
      ) : null}
      <AnswerTiles
        label={t("invoices.howPaid")}
        answers={WAYS.map((id) => ({ id, label: t(`close.method.${id}`) }))}
        disabled={isBusy || !canSend}
        working={isBusy ? (WAYS.find((way) => way === working) ?? null) : null}
        onAnswer={onAnswer}
      />
    </BottomSheet>
  );
}
