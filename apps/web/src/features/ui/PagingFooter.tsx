import { t } from "../../i18n";
import { Icon, type IconName } from "./Icon";
import { text } from "./styles";

function Arrow({
  label,
  icon,
  on,
  onPress,
}: {
  label: string;
  icon: IconName;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={!on}
      onClick={onPress}
      style={{
        display: "flex",
        padding: "var(--space-xs)",
        border: "none",
        borderRadius: "var(--radius-sm)",
        background: "none",
        color: on ? "var(--color-ink)" : "var(--color-ink-muted)",
        cursor: on ? "pointer" : "default",
      }}
    >
      <Icon name={icon} flip />
    </button>
  );
}

/**
 * "Showing 1–25 of 40 jobs" with back and ahead (design web 03 footer). The page passes its own
 * words and which arrows are on.
 */
export function PagingFooter({
  showing,
  back,
  ahead,
  onBack,
  onAhead,
}: {
  showing: string;
  back: boolean;
  ahead: boolean;
  onBack: () => void;
  onAhead: () => void;
}) {
  return (
    <footer
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "var(--space-md) var(--space-lg)",
      }}
    >
      <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>{showing}</p>
      <div style={{ display: "flex", gap: "var(--space-sm)" }}>
        <Arrow label={t("ui.previousPage")} icon="chevron-left" on={back} onPress={onBack} />
        <Arrow label={t("ui.nextPage")} icon="chevron-right" on={ahead} onPress={onAhead} />
      </div>
    </footer>
  );
}
