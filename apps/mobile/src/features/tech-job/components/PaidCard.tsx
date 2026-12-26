// Close the job, the first card (design/v4/ux-review/phone-close-job.png): the price, the tax
// on top, how they paid, and who has the money now.
import { tokens } from "@jovi/shared";
import { AmountInput, Card, Input, Segmented } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { type CloseForm, howOf, pickHow, pickMethod, pickPaidTo, typedAmount } from "../close-form";
import type { CloseTax } from "../hooks/use-close-tax";

// Built on each render, so the words follow the locale (constants-and-text.md).
const hows = () =>
  (["cash", "card", "zelle", "other"] as const).map((value) => ({
    value,
    label: t(`close.method.${value}`),
  }));
const others = () =>
  (["check", "venmo"] as const).map((value) => ({ value, label: t(`close.method.${value}`) }));
const receivers = (techName: string | null) => [
  {
    value: "tech" as const,
    label: techName ? t("close.owner.hasIt", { name: techName }) : t("close.paidTo.tech"),
  },
  { value: "business" as const, label: t("close.paidTo.business") },
];

export function PaidCard({
  form,
  tax,
  techName,
  disabled,
  onChange,
}: {
  form: CloseForm;
  tax: CloseTax;
  /** The tech's, when an owner closes (B522); null: the tech closes. */
  techName: string | null;
  disabled: boolean;
  onChange: (form: CloseForm) => void;
}) {
  const { amountText, paymentMethod } = form;
  const otherMethod = paymentMethod === "check" || paymentMethod === "venmo" ? paymentMethod : null;
  return (
    <Card>
      <View style={styles.fields}>
        <AmountInput
          label={t("newJob.price")}
          value={amountText && `$${amountText}`}
          placeholder="$0.00"
          disabled={disabled}
          onChangeText={(typed) => onChange({ ...form, amountText: typedAmount(typed) })}
        />
        <Input
          label={t("priced.tax")}
          placeholder={t("priced.noTax")}
          value={tax.value}
          onChangeText={(taxText) => onChange({ ...form, taxText })}
          hint={tax.hint}
          error={tax.error}
          disabled={disabled}
          keyboardType="decimal-pad"
          ltr
        />
        <Segmented
          label={t("close.method")}
          options={hows()}
          value={howOf(form)}
          disabled={disabled}
          onValueChange={(how) => onChange(pickHow(form, how))}
        />
        {form.other ? (
          <Segmented
            field
            label={t("close.otherMethod")}
            options={others()}
            value={otherMethod}
            disabled={disabled}
            onValueChange={(method) => onChange(pickMethod(form, method))}
          />
        ) : null}
        {paymentMethod ? (
          <Segmented
            field
            label={t("close.paidTo")}
            options={receivers(techName)}
            value={form.paidTo}
            disabled={disabled}
            onValueChange={(who) => onChange(pickPaidTo(form, who))}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ fields: { gap: tokens.space[4] } });
