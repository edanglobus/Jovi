// Close the job, the service fee row: its own line on the receipt, and its field once it is open (B1010).
// Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices
import { type Cents, formatMoney, tokens } from "@jovi/shared";
import { Input, ListRow, RowButton } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { amountCents, typedAmount } from "../close-form";
import type { ClosePage } from "../hooks/use-close-page";
import { ROW_ICONS } from "../row-icons";

export function FeeRow({ page }: { page: ClosePage }) {
  const { form, setForm, sending } = page;
  const [isOpen, setIsOpen] = useState(false);
  const cents = amountCents(form.feeText);
  const word = isOpen ? "close.rowDone" : cents === 0 ? "close.rowAdd" : "close.rowEdit";
  return (
    <View>
      <ListRow
        icon="receipt"
        title={t("close.fee")}
        line={cents === 0 ? t("close.optional") : formatMoney(cents as Cents)}
        end={
          <RowButton
            icon={ROW_ICONS[word]}
            aria-label={`${t(word)}: ${t("close.fee")}`}
            disabled={sending}
            onPress={() => setIsOpen(!isOpen)}
          >
            {t(word)}
          </RowButton>
        }
      />
      {isOpen ? (
        <View style={styles.field}>
          <Input
            label={t("close.fee")}
            hint={t("close.feeHint")}
            placeholder="$0.00"
            value={form.feeText && `$${form.feeText}`}
            onChangeText={(typed) => setForm({ ...form, feeText: typedAmount(typed) })}
            disabled={sending}
            inputMode="decimal"
            ltr
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { paddingHorizontal: tokens.space[4], paddingBottom: tokens.space[4] },
});
