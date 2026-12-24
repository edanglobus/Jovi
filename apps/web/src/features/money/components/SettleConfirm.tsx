import { Button } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { muted, text } from "../../ui";
import type { SettleView } from "../hooks/use-settle";
import type { SettleDialog } from "../settle";

/** The confirm step inside the tech drawer, in the phone's approved words (B89). */
export function SettleConfirm({
  words,
  settle,
  canSend,
}: {
  /** Fixed when the step opened, not the live balance: Confirm sends this amount. */
  words: SettleDialog;
  settle: SettleView;
  /** Off while offline: Confirm can't be sent. */
  canSend: boolean;
}) {
  return (
    <section
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-md)",
        padding: "var(--space-lg)",
        borderRadius: "var(--radius-lg)",
        background: "var(--color-soft)",
      }}
    >
      <h3 style={{ ...text("headline"), margin: 0, color: "var(--color-ink)" }}>{words.title}</h3>
      <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>{words.body}</p>
      {settle.failed ? (
        <p role="alert" style={{ ...muted, color: "var(--color-danger)" }}>
          {settle.failed}
        </p>
      ) : null}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-sm)" }}>
        <Button variant="secondary" size="sm" onClick={() => settle.cancel()}>
          {words.cancel}
        </Button>
        <Button
          size="sm"
          disabled={!canSend || settle.sending}
          onClick={() => {
            if (canSend) settle.confirm();
          }}
        >
          {settle.failed ? t("ui.error.retry") : words.confirm}
        </Button>
      </div>
    </section>
  );
}
