import { Button } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { type BusyText, muted, PanelCheck, text } from "../../ui";

export interface TechBusyProps {
  dialog: BusyText;
  /** "Assign to Mike anyway" or "Move to Mike anyway". */
  anyway: string;
  /** The button that sends nothing; "Pick another tech" when left out. */
  stay?: string;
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
  stay = t("calendar.assign.pickAnother"),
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
      stay={{ label: stay, onPress: onPickAnother }}
      go={{ label: anyway, onPress: onAnyway, disabled: sending }}
    >
      {dialog.freeAt ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-sm)",
            borderRadius: "var(--radius-md)",
            // No box in the new look: its white buttons stand on the gray question (ui.css).
            padding: "var(--free-techs-room, var(--space-md))",
            background: "var(--free-techs-fill, var(--color-soft))",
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
