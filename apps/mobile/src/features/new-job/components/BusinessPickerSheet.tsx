// New job / Business picker: "Create this job for", one line per business ("You own it" or "You take
// jobs here") and a check on the chosen one. Words and lines come from pickerSheet in ../business.ts.
import { GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { BottomSheet } from "../../shell";
import type { pickerSheet } from "../business";

export function BusinessPickerSheet({
  open,
  sheet,
  onPick,
  onClose,
}: {
  open: boolean;
  sheet: ReturnType<typeof pickerSheet> | null;
  onPick: (businessId: string) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet
      isOpen={open && sheet !== null}
      title={sheet?.title ?? ""}
      line={sheet?.body}
      closeLabel={t("newJob.business.close")}
      onClose={onClose}
    >
      <GroupCard role="radiogroup">
        {(sheet?.lines ?? []).map((line) => (
          <ListRow
            key={line.id}
            title={line.name}
            line={line.subtitle}
            picked={line.checked}
            onPress={() => onPick(line.id)}
          />
        ))}
      </GroupCard>
    </BottomSheet>
  );
}
