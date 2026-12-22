import { Icon } from "@jovi/ui/web";
import { t } from "../../i18n";
import { Button } from "./Button";
import { iconTile, text } from "./styles";

/**
 * The page could not load (01 Error frame): icon tile, title, body, "Try again". With
 * `minBlockSize` it sits on a surface card of that least height, in the place of a grid.
 */
export function ErrorState({
  onRetry,
  title,
  body,
  minBlockSize,
}: {
  onRetry: () => void;
  title?: string;
  body?: string;
  /** Least height in px; also puts the state on a surface card. */
  minBlockSize?: number;
}) {
  const card =
    minBlockSize === undefined
      ? {}
      : {
          justifyContent: "center",
          minBlockSize,
          borderRadius: "var(--radius-lg)",
          background: "var(--color-surface)",
        };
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
        ...card,
      }}
    >
      <div
        style={{
          ...iconTile("var(--color-danger-soft)", "var(--color-danger)"),
          borderRadius: "var(--radius-md)",
        }}
      >
        <Icon name="warning" size={28} />
      </div>
      <h2 style={{ ...text("title2"), margin: 0, color: "var(--color-ink)" }}>
        {title ?? t("ui.error.title")}
      </h2>
      <p style={{ ...text("callout"), margin: 0, color: "var(--color-ink-muted)" }}>
        {body ?? t("ui.error.body")}
      </p>
      <Button onPress={onRetry}>{t("ui.error.retry")}</Button>
    </section>
  );
}
