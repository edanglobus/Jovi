import { t } from "../../i18n";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { iconTile, text } from "./styles";

/** The page could not load (01 Error frame): icon tile, title, body, "Try again". */
export function ErrorState({ onRetry, title }: { onRetry: () => void; title?: string }) {
  return (
    <section
      role="alert"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "var(--space-md)",
        padding: "var(--space-xxxl)",
        textAlign: "center",
      }}
    >
      <div
        style={{
          ...iconTile("var(--color-danger-soft)", "var(--color-danger)"),
          borderRadius: "var(--radius-md)",
        }}
      >
        <Icon name="alert" size={28} />
      </div>
      <h2 style={{ ...text("title2"), margin: 0, color: "var(--color-ink)" }}>
        {title ?? t("ui.error.title")}
      </h2>
      <p style={{ ...text("callout"), margin: 0, color: "var(--color-ink-muted)" }}>
        {t("ui.error.body")}
      </p>
      <Button onPress={onRetry}>{t("ui.error.retry")}</Button>
    </section>
  );
}
