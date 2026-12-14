import { t } from "../../../i18n";
import { Button, Icon, text } from "../../ui";
import { dayTitle } from "../calendar";
import { Legend } from "./Legend";

const arrow = {
  display: "inline-flex",
  padding: "var(--space-xs)",
  border: "none",
  borderRadius: "var(--radius-sm)",
  background: "transparent",
  color: "var(--color-ink)",
  cursor: "pointer",
} as const;

/** Day arrows, the day's title, Today, and the legend (design toolbar; no Day / Week switch). */
export function Toolbar({
  day,
  onBack,
  onAhead,
  onToday,
}: {
  day: string;
  onBack: () => void;
  onAhead: () => void;
  onToday: () => void;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "var(--space-md)",
        marginBlockEnd: "var(--space-lg)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
        <button type="button" aria-label={t("calendar.previousDay")} onClick={onBack} style={arrow}>
          <Icon name="chevron-left" flip />
        </button>
        <h2 style={{ ...text("title2"), margin: 0, color: "var(--color-ink)" }}>{dayTitle(day)}</h2>
        <button type="button" aria-label={t("calendar.nextDay")} onClick={onAhead} style={arrow}>
          <Icon name="chevron-right" flip />
        </button>
        <Button variant="ghost" onPress={onToday}>
          {t("calendar.today")}
        </Button>
      </div>
      <Legend />
    </div>
  );
}
