import type { Balance } from "@jovi/shared";
import { t } from "../../../i18n";
import { buttonStyle, offStyle, text } from "../../ui";
import { amountText, techRows } from "../money";

/** Settle up (design header button): a menu of techs with a balance not 0, then the confirm step. */
export function SettleUpMenu({
  balances,
  open,
  on,
  onOpen,
  onPick,
}: {
  balances: Balance[];
  open: boolean;
  /** Off while offline: nothing can be sent. */
  on: boolean;
  onOpen: (open: boolean) => void;
  onPick: (techId: string) => void;
}) {
  // Dates are not shown here, so any zone does for the rows.
  const techs = techRows(balances, [], "UTC").filter((row) => row.cents !== 0);
  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open && on}
        disabled={!on}
        onClick={() => onOpen(!open)}
        style={{ ...buttonStyle("accent"), ...(!on && offStyle) }}
      >
        {t("money.settleUp")}
      </button>
      {open && on ? (
        <div
          role="menu"
          aria-label={t("money.settleUp")}
          data-header-menu=""
          style={{
            position: "absolute",
            insetBlockStart: "100%",
            insetInlineEnd: 0,
            zIndex: 1,
            display: "flex",
            flexDirection: "column",
            minInlineSize: 220,
            marginBlockStart: "var(--space-xs)",
            padding: "var(--space-xs)",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--color-separator)",
            background: "var(--color-surface)",
          }}
        >
          {techs.map((row) => (
            <button
              key={row.techId}
              type="button"
              role="menuitem"
              onClick={() => onPick(row.techId)}
              style={{
                ...text("body"),
                display: "flex",
                justifyContent: "space-between",
                gap: "var(--space-lg)",
                padding: "var(--space-sm) var(--space-md)",
                border: "none",
                borderRadius: "var(--radius-sm)",
                background: "transparent",
                color: "var(--color-ink)",
                cursor: "pointer",
              }}
            >
              <span>{row.name}</span>
              <span>{amountText(row.cents)}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
