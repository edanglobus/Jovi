// Close the job, the first card (design/v4/ux-review/phone-close-job.png): what the customer paid,
// how, and who has the money now.
import { AmountInput, Card, Segmented, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { type CloseForm, howOf, pickHow, pickMethod, pickPaidTo, typedAmount } from "../close-form";

// Built on each render, so the words follow the locale (constants-and-text.md).
const hows = () =>
  (["cash", "card", "zelle", "other"] as const).map((value) => ({
    value,
    label: t(`close.method.${value}`),
  }));
const others = () =>
  (["check", "venmo"] as const).map((value) => ({ value, label: t(`close.method.${value}`) }));
const receivers = () =>
  (["tech", "business"] as const).map((value) => ({ value, label: t(`close.paidTo.${value}`) }));

export function PaidCard({
  form,
  disabled,
  onChange,
}: {
  form: CloseForm;
  disabled: boolean;
  onChange: (form: CloseForm) => void;
}) {
  const { amountText, paymentMethod } = form;
  const otherMethod = paymentMethod === "check" || paymentMethod === "venmo" ? paymentMethod : null;
  return (
    <Card>
      <View style={styles.fields}>
        <AmountInput
          label={t("close.paid")}
          value={amountText && `$${amountText}`}
          placeholder="$0.00"
          disabled={disabled}
          onChangeText={(typed) => onChange({ ...form, amountText: typedAmount(typed) })}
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
            options={receivers()}
            value={form.paidTo}
            disabled={disabled}
            onValueChange={(who) => onChange(pickPaidTo(form, who))}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ fields: { gap: space.lg } });
