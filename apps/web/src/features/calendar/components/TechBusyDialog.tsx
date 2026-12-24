import { Button } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { muted, PanelCheck, text } from "../../ui";
import type { BusyDialog } from "../assign";

export interface TechBusyProps {
  dialog: BusyDialog;
  /** "Assign to Mike anyway" or "Move to Mike anyway". */
  anyway: string;
  /** The anyway call was sent and has not answered. */
  sending: boolean;
  onPickAnother: () => void;
  onPickFree: (techId: string) => void;
  onAnyway: () => void;
}

/** Tech busy (design 188:9559): who they overlap, who is free instead, or assign anyway. */
export function TechBusyDialog({
  dialog,
  anyway,
  sending,
  onPickAnother,
  onPickFree,
  onAnyway,
}: TechBusyProps) {
  return (
    <PanelCheck
      icon="warning"
      title={dialog.title}
      description={dialog.body}
      main="stay"
      stay={{ label: t("calendar.assign.pickAnother"), onPress: onPickAnother }}
      go={{ label: anyway, onPress: onAnyway, disabled: sending }}
    >
      {dialog.freeAt ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-sm)",
            padding: "var(--space-md)",
            borderRadius: "var(--radius-md)",
            background: "var(--color-soft)",
          }}
        >
          <p style={{ ...text("caption"), ...muted, margin: 0 }}>{dialog.freeAt}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-sm)" }}>
            {dialog.free.map((tech) => (
              <Button
                key={tech.id}
                variant="secondary"
                size="sm"
                onClick={() => onPickFree(tech.id)}
              >
                {tech.name}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </PanelCheck>
  );
}
