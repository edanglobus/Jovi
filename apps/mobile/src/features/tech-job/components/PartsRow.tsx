// Close the job, the parts row: how many and what they cost, and the lines under it once it is open.
import { type Cents, formatMoney } from "@jovi/shared";
import { ListRow, TextLink } from "@jovi/ui";
import { useState } from "react";
import { View } from "react-native";
import { t } from "../../../i18n";
import { partsTotals } from "../close-form";
import type { ClosePage } from "../hooks/use-close-page";
import { PartsEditor } from "./PartsEditor";

export function PartsRow({ page }: { page: ClosePage }) {
  const [open, setOpen] = useState(false);
  const { form, part, sending } = page;
  const { lines, totalCents, businessPaidCents } = partsTotals(form.parts);
  const isAllMine = lines > 0 && businessPaidCents === 0;
  // A part that waits to be added keeps the lines open: the note under them says what to do.
  const isOpen = open || page.partWaits;
  const word = isOpen ? "close.partsDone" : lines === 0 ? "close.partsAdd" : "close.partsEdit";
  return (
    <View>
      <ListRow
        icon="briefcase"
        title={t(isAllMine ? "close.partsMine" : "close.parts")}
        line={
          lines === 0
            ? t("close.optional")
            : t("close.partsCount", { count: lines, cost: formatMoney(totalCents as Cents) })
        }
        end={
          <TextLink
            aria-label={`${t(word)}: ${t("close.parts")}`}
            disabled={sending}
            onPress={() => setOpen(!isOpen)}
          >
            {t(word)}
          </TextLink>
        }
      />
      {isOpen ? (
        <PartsEditor
          parts={form.parts}
          part={part}
          waits={page.partWaits}
          onChange={(parts) => page.setForm({ ...form, parts })}
          onPart={page.setPart}
        />
      ) : null}
    </View>
  );
}
