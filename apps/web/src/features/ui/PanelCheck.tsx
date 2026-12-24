// A check over a side panel ("Cancel this job?"): the shared `Dialog` with a way back and a way on.
// Escape is the way back; a press on the dimmed page does nothing, so nothing typed is lost.
import { Button, Dialog, type DialogProps, openDrawer } from "@jovi/ui/web";
import { useRef } from "react";
import { useOpenerFocus } from "./use-opener-focus";

export type PanelCheckProps = Pick<DialogProps, "title" | "description" | "icon" | "children"> & {
  /** The way back: closes the check, changes nothing. */
  stay: { label: string; onPress: () => void };
  /** The way on. */
  go: { label: string; onPress: () => void; disabled?: boolean; destructive?: boolean };
  /** The main button, which is the last one: `stay` when the way on is a risk ("Assign anyway"). */
  main?: "stay" | "go";
};

export function PanelCheck({ stay, go, main = "go", ...words }: PanelCheckProps) {
  const toOpener = useOpenerFocus();
  const hasStayed = useRef(false);
  const onStay = () => {
    hasStayed.current = true;
    stay.onPress();
  };
  const goButton = (
    <Button
      key="go"
      size="sm"
      variant={go.destructive ? "destructive" : main === "go" ? "primary" : "secondary"}
      onClick={go.onPress}
      disabled={go.disabled}
    >
      {go.label}
    </Button>
  );
  const stayButton = (
    <Button
      key="stay"
      size="sm"
      variant={main === "stay" ? "primary" : "secondary"}
      onClick={onStay}
    >
      {stay.label}
    </Button>
  );
  return (
    <Dialog
      {...words}
      role="alertdialog"
      open
      onOpenChange={(open) => {
        if (!open) onStay();
      }}
      // The way on may take its opener away a moment later (a canceled job has no Cancel job).
      returnTo={() => (hasStayed.current ? toOpener() : openDrawer())}
      footer={main === "stay" ? [goButton, stayButton] : [stayButton, goButton]}
    />
  );
}
