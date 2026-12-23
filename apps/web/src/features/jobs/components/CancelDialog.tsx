// Cancel this job? (B227, design jobs-cancel-job-reason 212:10356): the line under the title,
// four reasons (Other opens a short text field), then Keep job (the safe choice) and Cancel job.
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { Button, Dialog, muted, OverPanel, text } from "../../ui";
import { CANCEL_OTHER_MAX, cancelChoices } from "../cancel";
import type { CancelView } from "../hooks/use-cancel";

const row = (picked: boolean): CSSProperties => ({
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-xs)",
  padding: "var(--space-md)",
  borderRadius: "var(--radius-md)",
  border: `1px solid ${picked ? "var(--color-accent)" : "transparent"}`,
  background: picked ? "var(--color-accent-soft)" : "var(--color-soft)",
});

const field: CSSProperties = {
  ...text("body"),
  padding: "var(--space-sm)",
  borderRadius: "var(--radius-sm)",
  border: "1px solid var(--color-separator)",
  background: "var(--color-surface)",
  color: "var(--color-ink)",
};

export function CancelDialog({ cancel, line }: { cancel: CancelView; line: string }) {
  if (!cancel.open) return null;
  const { failure } = cancel;
  return (
    <OverPanel>
      <Dialog title={t("jobs.cancel.title")} role="dialog" onClose={cancel.onClose}>
        <div
          style={{
            alignSelf: "stretch",
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-sm)",
            textAlign: "start",
          }}
        >
          <p style={{ ...text("body"), ...muted, margin: 0 }}>{line}</p>
          {cancelChoices().map(({ value, label }) => {
            const picked = cancel.choice === value;
            return (
              <div key={value} style={row(picked)}>
                <label
                  style={{
                    ...text("headline"),
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-sm)",
                  }}
                >
                  <input
                    type="radio"
                    name="cancel-reason"
                    checked={picked}
                    onChange={() => cancel.onChoice(value)}
                  />
                  {label}
                </label>
                {value !== "other" ? null : picked ? (
                  <input
                    type="text"
                    aria-label={t("jobs.cancel.otherHint")}
                    placeholder={t("jobs.cancel.otherHint")}
                    maxLength={CANCEL_OTHER_MAX}
                    value={cancel.other}
                    onChange={(event) => cancel.onOther(event.target.value)}
                    style={field}
                  />
                ) : (
                  <span style={{ ...text("footnote"), ...muted }}>
                    {t("jobs.cancel.otherHint")}
                  </span>
                )}
              </div>
            );
          })}
          {failure ? (
            <div
              role="alert"
              style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}
            >
              <p style={{ ...text("subhead"), margin: 0, color: "var(--color-danger)" }}>
                {failure.message}
              </p>
              {failure.tryAgain ? (
                <Button variant="ghost" onPress={cancel.onRetry} disabled={cancel.sending}>
                  {t("jobs.cancel.tryAgain")}
                </Button>
              ) : null}
            </div>
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-sm)" }}>
            <Button variant="ghost" onPress={cancel.onClose}>
              {t("jobs.cancel.keep")}
            </Button>
            <Button
              variant="danger"
              onPress={cancel.onSend}
              disabled={!cancel.sendable || cancel.sending}
            >
              {t("jobs.cancel.send")}
            </Button>
          </div>
        </div>
      </Dialog>
    </OverPanel>
  );
}
