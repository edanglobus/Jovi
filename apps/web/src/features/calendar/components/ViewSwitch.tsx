import { t } from "../../../i18n";
import { text } from "../../ui";
import type { CalendarView } from "../calendar";
import { SWITCH_INSET, SWITCH_MIN_WIDTH } from "./looks";

const VIEWS: CalendarView[] = ["day", "week"];

/** The Day / Week switch (design toolbar, right side). */
export function ViewSwitch({
  view,
  onView,
}: {
  view: CalendarView;
  onView: (view: CalendarView) => void;
}) {
  return (
    <div
      style={{
        display: "flex",
        padding: SWITCH_INSET,
        borderRadius: "var(--radius-sm)",
        background: "var(--color-soft)",
      }}
    >
      {VIEWS.map((one) => (
        <button
          key={one}
          type="button"
          aria-pressed={one === view}
          onClick={() => onView(one)}
          style={{
            ...text("subhead"),
            minInlineSize: SWITCH_MIN_WIDTH,
            padding: "var(--space-xs) var(--space-lg)",
            border: "none",
            borderRadius: "var(--radius-sm)",
            background: one === view ? "var(--color-surface)" : "transparent",
            color: one === view ? "var(--color-ink)" : "var(--color-ink-muted)",
            cursor: "pointer",
          }}
        >
          {t(`calendar.view.${one}`)}
        </button>
      ))}
    </div>
  );
}
