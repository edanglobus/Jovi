import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { Button, Icon, text } from "../../ui";
import type { CalendarView } from "../calendar";
import { Legend } from "./Legend";
import { ViewSwitch } from "./ViewSwitch";

const arrow = {
  display: "inline-flex",
  padding: "var(--space-xs)",
  border: "none",
  borderRadius: "var(--radius-sm)",
  background: "transparent",
  color: "var(--color-ink)",
  cursor: "pointer",
} as const;

/** Arrows, the day or week title, Today, the tech filter (Week), the legend and the Day / Week switch. */
export function Toolbar({
  view,
  title,
  onBack,
  onAhead,
  onToday,
  onView,
  filter,
}: {
  view: CalendarView;
  title: string;
  onBack: () => void;
  onAhead: () => void;
  onToday: () => void;
  onView: (view: CalendarView) => void;
  /** The tech filter, Week only (the design's Day has none). */
  filter?: ReactNode;
}) {
  const week = view === "week";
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
      <div
        style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-md)" }}
      >
        <button
          type="button"
          aria-label={t(week ? "calendar.previousWeek" : "calendar.previousDay")}
          onClick={onBack}
          style={arrow}
        >
          <Icon name="chevron-back" />
        </button>
        <h2 style={{ ...text("title2"), margin: 0, color: "var(--color-ink)" }}>{title}</h2>
        <button
          type="button"
          aria-label={t(week ? "calendar.nextWeek" : "calendar.nextDay")}
          onClick={onAhead}
          style={arrow}
        >
          <Icon name="chevron-forward" />
        </button>
        <Button variant="ghost" onPress={onToday}>
          {t("calendar.today")}
        </Button>
        {filter}
      </div>
      <div
        style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-lg)" }}
      >
        <Legend />
        <ViewSwitch view={view} onView={onView} />
      </div>
    </div>
  );
}
