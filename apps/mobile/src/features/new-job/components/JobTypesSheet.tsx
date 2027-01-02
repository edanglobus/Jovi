// Every job type with its price range (B858), behind More and "Next: which job?".
import type { JobType } from "@jovi/shared";
import { GroupCard, ListRow, SheetPage } from "@jovi/ui";
import { Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { BottomSheet } from "../../shell";
import { typePrice } from "../form";

export function JobTypesSheet({
  open,
  types,
  picked,
  onPick,
  onClose,
}: {
  open: boolean;
  types: readonly JobType[];
  picked: string | null;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const isNewLook = useIsNewLook();
  if (!open) return null;
  const list = (
    <GroupCard role="radiogroup" aria-label={t("newJob.jobType")}>
      {types.map((type) => (
        <ListRow
          key={type.id}
          title={type.name}
          {...(typePrice(type) && { line: typePrice(type) })}
          picked={type.id === picked}
          onPress={() => {
            onPick(type.id);
            onClose();
          }}
        />
      ))}
    </GroupCard>
  );
  if (isNewLook) {
    return (
      <BottomSheet title={t("newJob.what")} closeLabel={t("newJob.page.close")} onClose={onClose}>
        {list}
      </BottomSheet>
    );
  }
  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SheetPage
        title={t("newJob.jobType.all")}
        action={{ label: t("newJob.done"), onPress: onClose }}
        ground="page"
        bottomInset={bottom}
      >
        {list}
      </SheetPage>
    </Modal>
  );
}
