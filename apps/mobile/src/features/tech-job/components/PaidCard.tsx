// Close the job, the first card (design/v4/ux-review/phone-close-job.png): the price, how they
// paid, and who has the money now.
import { tokens } from "@jovi/shared";
import { AmountInput, Card, Checkbox, FormNote, Segmented } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import {
  type CloseForm,
  howOf,
  pickHow,
  pickMethod,
  pickNotPaid,
  pickPaidTo,
  typedAmount,
} from "../close-form";

// Built on each render, so the words follow the locale (constants-and-text.md).
const hows = () =>
  (["cash", "card", "zelle", "other"] as const).map((value) => ({
    value,
    label: t(`close.method.${value}`),
  }));
const others = () =>
  (["check", "venmo"] as const).map((value) => ({ value, label: t(`close.method.${value}`) }));
export const receivers = (techName: string | null) => [
  {
    value: "tech" as const,
    label: techName ? t("close.owner.hasIt", { name: techName }) : t("close.paidTo.tech"),
  },
  { value: "business" as const, label: t("close.paidTo.business") },
];

export interface PaidProps {
  form: CloseForm;
  /** The price told on the phone until one is typed. */
  amountText: string;
  isTold: boolean;
  /** Under another price: "$160", what was told on the phone. */
  told: string | null;
  /** The tech's, when an owner closes (B522); null: the tech closes. */
  techName: string | null;
  asksWho: boolean;
  /** Under Not paid yet: what comes later. */
  notPaidHint: string;
  disabled: boolean;
  onChange: (form: CloseForm) => void;
}

export function PaidCard({
  form,
  amountText,
  isTold,
  techName,
  asksWho,
  notPaidHint,
  disabled,
  onChange,
}: PaidProps) {
  const { paymentMethod } = form;
  const otherMethod = paymentMethod === "check" || paymentMethod === "venmo" ? paymentMethod : null;
  return (
    <Card>
      <View style={styles.fields}>
        <AmountInput
          label={t(isTold ? "techJob.know.price" : "newJob.price")}
          value={amountText && `$${amountText}`}
          placeholder="$0.00"
          disabled={disabled}
          onChangeText={(typed) =>
            onChange({ ...form, amountText: typedAmount(typed), amountTyped: true })
          }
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
        {paymentMethod && asksWho ? (
          <Segmented
            field
            label={t("close.paidTo")}
            options={receivers(techName)}
            value={form.paidTo}
            disabled={disabled}
            onValueChange={(who) => onChange(pickPaidTo(form, who))}
          />
        ) : null}
        <View>
          <Checkbox
            label={t("close.notPaid")}
            checked={form.notPaid}
            disabled={disabled}
            onCheckedChange={(notPaid) => onChange(pickNotPaid(form, notPaid))}
          />
          {form.notPaid ? <FormNote announce>{notPaidHint}</FormNote> : null}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ fields: { gap: tokens.space[4] } });
