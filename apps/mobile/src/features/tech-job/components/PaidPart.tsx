// Close the job in the new look (design/v4/servlex-look 30, "The amount was different"): the price, big, and every way
// to pay as a pill, with Not paid yet as the last one. ./PaidCard is the look before it; both stand until B920.
import { tokens } from "@jovi/shared";
import { AmountInput, ChoiceChips, FormNote, Segmented } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { pickMethod, pickNotPaid, pickPaidTo, typedAmount } from "../close-form";
import { type PaidProps, receivers } from "./PaidCard";

/** In the order of the question before it, with Not paid yet last. */
const WAYS = ["cash", "card", "zelle", "check", "venmo"] as const;
type Answer = (typeof WAYS)[number] | "not_paid";
const answers = (): { value: Answer; label: string }[] => [
  ...WAYS.map((value) => ({ value, label: t(`close.method.${value}`) })),
  { value: "not_paid", label: t("close.notPaid") },
];

export function PaidPart({
  form,
  amountText,
  isTold,
  told,
  techName,
  asksWho,
  notPaidHint,
  disabled,
  onChange,
}: PaidProps) {
  const answer = (picked: Answer) =>
    onChange(
      picked === "not_paid"
        ? pickNotPaid(form, true)
        : pickMethod({ ...form, other: false, notPaid: false }, picked),
    );
  return (
    <View style={styles.box}>
      <View>
        <AmountInput
          label={t(isTold ? "techJob.know.price" : "newJob.price")}
          value={amountText && `$${amountText}`}
          placeholder="$0.00"
          disabled={disabled}
          onChangeText={(typed) =>
            onChange({ ...form, amountText: typedAmount(typed), amountTyped: true })
          }
        />
        {told ? (
          <View style={styles.told}>
            <FormNote>{t("close.toldWas", { amount: told })}</FormNote>
          </View>
        ) : null}
      </View>
      <ChoiceChips
        hideLabel
        label={t("close.method")}
        choices={answers()}
        picked={form.notPaid ? "not_paid" : form.paymentMethod}
        // Pressing the picked one again keeps it.
        onPick={(picked) => picked && answer(picked)}
        disabled={disabled}
      />
      {form.notPaid ? <FormNote announce>{notPaidHint}</FormNote> : null}
      {form.paymentMethod && asksWho ? (
        <Segmented
          field
          isRound
          label={t("close.paidTo")}
          options={receivers(techName)}
          value={form.paidTo}
          disabled={disabled}
          onValueChange={(who) => onChange(pickPaidTo(form, who))}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: tokens.space[3] },
  told: { paddingHorizontal: tokens.space[1] },
});
