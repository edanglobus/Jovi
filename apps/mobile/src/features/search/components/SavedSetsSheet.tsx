// Jobs / Saved sets: one row per set (name, what it picks) and "Save current filters". The words and
// rows come from savedSetsView.
import { Button, FormNote, GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { BottomSheet } from "../../shell";
import type { SavedSetsView } from "../search";

export function SavedSetsSheet({
  open,
  view,
  message,
  onPick,
  onSave,
  onClose,
}: {
  open: boolean;
  view: SavedSetsView;
  message: string | null;
  onPick: (id: string) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet
      isOpen={open}
      title={view.title}
      line={view.subtitle}
      closeLabel={t("search.savedSets.close")}
      onClose={onClose}
    >
      {view.rows.length > 0 ? (
        <GroupCard>
          {view.rows.map((row) => (
            <ListRow
              key={row.id}
              title={row.name}
              line={row.summary}
              onPress={() => onPick(row.id)}
            />
          ))}
        </GroupCard>
      ) : null}
      {view.save ? (
        <Button variant="secondary" loading={view.saving} onPress={onSave}>
          {view.save}
        </Button>
      ) : null}
      {message ? <FormNote tone="error">{message}</FormNote> : null}
    </BottomSheet>
  );
}
