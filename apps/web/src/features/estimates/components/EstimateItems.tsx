import { LineItems } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { itemLabels, PricedItems, pricedTotals, savedRows } from "../../ui";
import type { EstimateEditor } from "../hooks/use-estimate-editor";

/** The items and the API's totals: fields for a draft, else plain text. */
export function EstimateItems({ editor }: { editor: EstimateEditor }) {
  const { isEditing, shown, amountsStale } = editor;
  if (isEditing) {
    return (
      <PricedItems fields={editor} saved={amountsStale ? null : shown} isStale={amountsStale} />
    );
  }
  return (
    <LineItems
      label={t("priced.items")}
      labels={itemLabels()}
      rows={savedRows(shown?.lines ?? [])}
      totals={pricedTotals(shown)}
    />
  );
}
