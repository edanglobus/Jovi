// Close the job, the tax row: the rate on top of the price, and its field once it is open (B720).
// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes
import { taxPercentText, taxRateOfText, tokens } from "@jovi/shared";
import { Input, ListRow, RowButton } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { ClosePage } from "../hooks/use-close-page";
import { ROW_ICONS } from "../row-icons";

export function TaxRow({ page }: { page: ClosePage }) {
  const { form, setForm, tax, sending } = page;
  const [opened, setOpened] = useState(false);
  // Nobody closes with a rate they have to look at hidden behind a word.
  const mustShow = tax.isUnread || tax.error !== undefined;
  const isOpen = opened || mustShow;
  const word = isOpen ? "close.rowDone" : tax.value === "" ? "close.rowAdd" : "close.rowEdit";
  return (
    <View>
      <ListRow
        icon="wallet"
        title={t("priced.tax")}
        // "No tax" is said only when that is known.
        {...(!tax.isUnread && !tax.isReading && { line: rateLine(tax.value) })}
        end={
          mustShow ? null : (
            <RowButton
              icon={ROW_ICONS[word]}
              aria-label={`${t(word)}: ${t("priced.tax")}`}
              disabled={sending}
              onPress={() => setOpened(!isOpen)}
            >
              {t(word)}
            </RowButton>
          )
        }
      />
      {isOpen ? (
        <View style={styles.field}>
          <Input
            label={t("priced.tax")}
            placeholder={t("priced.noTax")}
            value={tax.value}
            onChangeText={(taxText) => {
              setOpened(true);
              setForm({ ...form, taxText });
            }}
            hint={tax.hint}
            error={tax.error}
            disabled={sending}
            keyboardType="decimal-pad"
            ltr
          />
        </View>
      ) : null}
    </View>
  );
}

/** "8.25" typed is "8.25%" here; what is no rate shows as typed, with its error under it. */
function rateLine(typed: string): string {
  const rate = taxRateOfText(typed);
  if (rate === undefined) return typed;
  return rate === null ? t("priced.noTax") : taxPercentText(rate);
}

const styles = StyleSheet.create({
  field: { paddingHorizontal: tokens.space[4], paddingBottom: tokens.space[4] },
});
