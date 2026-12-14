import { t } from "../../i18n";
import { text } from "./styles";

const block = (blockSize: number) => ({
  blockSize,
  borderRadius: "var(--radius-md)",
  background: "var(--color-soft)",
});

/** Page still loading (01 Loading frame): a status line and skeleton blocks. */
export function LoadingState() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      <p role="status" style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>
        {t("ui.loading")}
      </p>
      <div data-skeleton="" style={block(96)} />
      <div data-skeleton="" style={block(240)} />
      <div data-skeleton="" style={block(160)} />
    </div>
  );
}
