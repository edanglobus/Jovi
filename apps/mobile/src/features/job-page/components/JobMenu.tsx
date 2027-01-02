// The three dots of a job's page (B1028): what is pressed once in a while, in a sheet. Red is last.
import { Button, IconButton } from "@jovi/ui";
import { useRef, useState } from "react";
import { Platform } from "react-native";
import { t } from "../../../i18n";
import { BottomSheet, sheetHandoff } from "../../shell";

export type JobAction = { label: string; isRed?: boolean; onPress: () => void };

const run = (press: () => void) => press();

export function JobMenu({ title, actions }: { title: string; actions: readonly JobAction[] }) {
  const [isOpen, setIsOpen] = useState(false);
  // What it opens can be a sheet too: an iPhone shows that only once this one has gone.
  const handoff = useRef(sheetHandoff<() => void>(Platform.OS)).current;
  return (
    <>
      <IconButton
        look="round"
        size={32}
        icon="more-vertical"
        accessibilityLabel={t("jobPage.more")}
        onPress={() => setIsOpen(true)}
      />
      <BottomSheet
        isOpen={isOpen}
        title={title}
        closeLabel={t("jobPage.closeMore")}
        onClose={() => setIsOpen(false)}
        onDismiss={() => handoff.dismissed(run)}
      >
        {actions.map(({ label, isRed = false, onPress }) => (
          <Button
            key={label}
            variant={isRed ? "quietDestructive" : "secondary"}
            onPress={() => {
              setIsOpen(false);
              handoff.hand(onPress, run);
            }}
          >
            {label}
          </Button>
        ))}
      </BottomSheet>
    </>
  );
}
