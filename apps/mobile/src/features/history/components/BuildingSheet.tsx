// A big export is built in the background: the sheet names the file and says a notice comes when it is
// ready; OK closes it (B302).
import { Button, SheetPage } from "@jovi/ui";
import { Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { buildingSheet } from "../history";

export function BuildingSheet({
  file,
  onClose,
}: {
  /** The queued export; null hides the sheet. */
  file: { month: string; jobs: number } | null;
  onClose: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const words = file ? buildingSheet(file.month, file.jobs) : null;
  if (!words) return null;
  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SheetPage
        title={words.title}
        subtitle={words.fileName}
        lead={words.body}
        bottomInset={bottom}
        footer={<Button onPress={onClose}>{words.button}</Button>}
      >
        {null}
      </SheetPage>
    </Modal>
  );
}
