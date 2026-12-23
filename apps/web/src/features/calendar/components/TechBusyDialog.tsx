import { t } from "../../../i18n";
import { Button, buttonStyle, Dialog, Icon, muted, OverPanel, offStyle, text } from "../../ui";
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
    <OverPanel>
      <Dialog title={dialog.title} onClose={onPickAnother} icon={<Icon name="warning" />}>
        <p style={{ ...text("body"), ...muted, margin: 0 }}>{dialog.body}</p>
        {dialog.freeAt ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "var(--space-sm)",
              alignSelf: "stretch",
              padding: "var(--space-md)",
              borderRadius: "var(--radius-md)",
              background: "var(--color-soft)",
            }}
          >
            <p style={{ ...text("caption"), ...muted, margin: 0 }}>{dialog.freeAt}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-sm)" }}>
              {dialog.free.map((tech) => (
                <Button key={tech.id} variant="ghost" onPress={() => onPickFree(tech.id)}>
                  {tech.name}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
        <Button onPress={onPickAnother}>{t("calendar.assign.pickAnother")}</Button>
        <button
          type="button"
          onClick={onAnyway}
          disabled={sending}
          style={{
            ...buttonStyle("ghost"),
            border: "none",
            background: "transparent",
            color: "var(--color-accent)",
            ...(sending && offStyle),
          }}
        >
          {anyway}
        </button>
      </Dialog>
    </OverPanel>
  );
}
