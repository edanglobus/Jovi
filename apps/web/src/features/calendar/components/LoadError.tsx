import { t } from "../../../i18n";
import { Button, Icon, text } from "../../ui";

/**
 * The grid's place when the calendar did not load (design Day / Error 188:10186). Its own
 * component because the shared ErrorState has a fixed body.
 */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <section
      role="alert"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "var(--space-md)",
        minBlockSize: 480,
        padding: "var(--space-xxxl)",
        textAlign: "center",
        borderRadius: "var(--radius-lg)",
        background: "var(--color-surface)",
      }}
    >
      <div
        style={{
          display: "inline-flex",
          padding: "var(--space-sm)",
          borderRadius: "var(--radius-md)",
          background: "var(--color-danger-soft)",
          color: "var(--color-danger)",
        }}
      >
        <Icon name="alert" size={28} />
      </div>
      <h2 style={{ ...text("headline"), margin: 0, color: "var(--color-ink)" }}>
        {t("calendar.error")}
      </h2>
      <p style={{ ...text("callout"), margin: 0, color: "var(--color-ink-muted)" }}>
        {t("calendar.errorBody")}
      </p>
      <Button variant="ghost" onPress={onRetry}>
        {t("ui.error.retry")}
      </Button>
    </section>
  );
}
