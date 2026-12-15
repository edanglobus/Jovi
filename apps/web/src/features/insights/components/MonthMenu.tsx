import { t } from "../../../i18n";
import { buttonStyle, Icon, text } from "../../ui";
import { monthName } from "../insights";

/** The month chip and its menu: the business's current month and the 11 before, newest first. */
export function MonthMenu({
  shown,
  choices,
  open,
  onOpen,
  onPick,
}: {
  shown: string;
  choices: string[];
  open: boolean;
  onOpen: (open: boolean) => void;
  onPick: (month: string) => void;
}) {
  return (
    <div style={{ position: "relative", marginBlockEnd: "var(--space-lg)" }}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t("insights.month")}: ${monthName(shown)}`}
        onClick={() => onOpen(!open)}
        style={buttonStyle("ghost")}
      >
        <Icon name="calendar" size={16} />
        {monthName(shown)}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={t("insights.month")}
          style={{
            position: "absolute",
            insetBlockStart: "100%",
            zIndex: 1,
            display: "flex",
            flexDirection: "column",
            marginBlockStart: "var(--space-xs)",
            padding: "var(--space-xs)",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--color-separator)",
            background: "var(--color-surface)",
          }}
        >
          {choices.map((month) => (
            <button
              key={month}
              type="button"
              role="menuitemradio"
              aria-checked={month === shown}
              onClick={() => onPick(month)}
              style={{
                ...text("body"),
                padding: "var(--space-sm) var(--space-md)",
                border: "none",
                borderRadius: "var(--radius-sm)",
                textAlign: "start",
                cursor: "pointer",
                background: month === shown ? "var(--color-accent-soft)" : "transparent",
                color: "var(--color-ink)",
              }}
            >
              {monthName(month)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
