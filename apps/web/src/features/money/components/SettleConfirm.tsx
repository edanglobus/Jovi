import type { Balance } from "@jovi/shared";
import { t } from "../../../i18n";
import { Button, muted, text } from "../../ui";
import type { SettleView } from "../hooks/use-settle";
import { settleDialog } from "../settle";

/** The confirm step inside the tech drawer, in the phone's approved words (B89). */
export function SettleConfirm({
  tech,
  settle,
  canSend,
}: {
  tech: Balance;
  settle: SettleView;
  /** Off while offline: Confirm can't be sent. */
  canSend: boolean;
}) {
  const words = settleDialog(tech);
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
        <Button variant="ghost" onPress={settle.cancel}>
          {words.cancel}
        </Button>
        <Button
          disabled={!canSend || settle.sending}
          onPress={() => {
            if (canSend) settle.confirm();
          }}
        >
          {settle.failed ? t("ui.error.retry") : words.confirm}
        </Button>
      </div>
    </section>
  );
}
