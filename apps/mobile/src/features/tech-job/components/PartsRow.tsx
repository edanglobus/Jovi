// Close the job, the parts row: how many and what they cost, and the lines under it once it is open.
import { type Cents, formatMoney } from "@jovi/shared";
import { ListRow, RowButton } from "@jovi/ui";
import { View } from "react-native";
import { t } from "../../../i18n";
import { partsTotals } from "../close-form";
import type { ClosePage } from "../hooks/use-close-page";
import { ROW_ICONS } from "../row-icons";
import { PartsEditor } from "./PartsEditor";

export function PartsRow({ page }: { page: ClosePage }) {
  const { form, part, sending, techName, partsOpen: isOpen } = page;
  const { lines, totalCents, customerCents, businessPaidCents } = partsTotals(form.parts);
  const isAllTechs = lines > 0 && businessPaidCents === 0;
  const techsParts = techName
    ? t("close.owner.partsTheyPaid", { name: techName })
    : t("close.partsMine");
  const word = isOpen ? "close.rowDone" : lines === 0 ? "close.rowAdd" : "close.rowEdit";
  return (
    <View>
      <ListRow
        icon="briefcase"
        title={isAllTechs ? techsParts : t("close.parts")}
        line={
          lines === 0
            ? t("close.optional")
            : customerCents > 0
              ? t("close.partsPriced", {
                  count: lines,
                  price: formatMoney(customerCents as Cents),
                  cost: formatMoney(totalCents as Cents),
                })
              : t("close.partsCount", { count: lines, cost: formatMoney(totalCents as Cents) })
        }
        end={
          <RowButton
            icon={ROW_ICONS[word]}
            aria-label={`${t(word)}: ${t("close.parts")}`}
            disabled={sending}
            onPress={() => page.setPartsOpen(!isOpen)}
          >
            {t(word)}
          </RowButton>
        }
      />
      {isOpen ? (
        <PartsEditor
          parts={form.parts}
          part={part}
          techName={techName}
          asksWho={page.asksWhoPaid}
          customerName={page.customerName}
          disabled={sending}
          onChange={(parts) => page.setForm({ ...form, parts })}
          onPart={page.setPart}
        />
      ) : null}
    </View>
  );
}
