import type { Balance } from "@jovi/shared";
import { t } from "../../../i18n";
import { Banner, Icon, muted, text } from "../../ui";
import type { HistoryView } from "../hooks/use-money";
import { historyRows } from "../money";

/** Settlement history (design): every closing, newest first; a row opens it read-only. */
export function SettlementHistory({
  history,
  balances,
  timeZone,
  onSelect,
}: {
  history: HistoryView;
  balances: Balance[];
  timeZone: string;
  onSelect: (settlementId: string) => void;
}) {
  const rows = historyRows(history.settlements, balances, timeZone);
  return (
    <section aria-label={t("money.history.label")}>
      <h2 style={{ ...text("title2"), margin: 0, color: "var(--color-ink)" }}>
        {t("money.history.title")}
      </h2>
      <p
        style={{
          ...text("subhead"),
          marginBlock: "0 var(--space-lg)",
          color: "var(--color-ink-muted)",
        }}
      >
        {t("money.history.subtitle")}
      </p>
      {history.state === "error" ? (
        <Banner
          type="warning"
          title={t("money.history.error")}
          body={t("money.history.errorBody")}
          action={{ label: t("ui.error.retry"), onPress: history.onRetry }}
        />
      ) : null}
      {rows.length === 0 && history.state === "loading" ? (
        <p role="status" style={muted}>
          {t("money.history.loading")}
        </p>
      ) : null}
      {rows.length === 0 && history.state === "ready" ? (
        <p style={muted}>{t("money.history.empty")}</p>
      ) : null}
      {rows.length > 0 ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {rows.map((row) => (
            <li key={row.id} data-settlement="">
              <button
                type="button"
                onClick={() => onSelect(row.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-md)",
                  inlineSize: "100%",
                  padding: "var(--space-md) 0",
                  border: "none",
                  borderBlockEnd: "1px solid var(--color-separator)",
                  background: "transparent",
                  textAlign: "start",
                  cursor: "pointer",
                }}
              >
                <span style={{ display: "flex", color: "var(--color-accent)" }}>
                  <Icon name="wallet" />
                </span>
                <span
                  style={{ display: "flex", flexDirection: "column", flex: 1, minInlineSize: 0 }}
                >
                  <span style={{ ...text("body"), color: "var(--color-ink)" }}>{row.name}</span>
                  <span style={muted}>{row.closed}</span>
                </span>
                <span style={{ ...text("body"), whiteSpace: "nowrap", color: "var(--color-ink)" }}>
                  {row.amount}
                </span>
                <span style={{ display: "flex", color: "var(--color-ink-muted)" }}>
                  <Icon name="chevron-forward" size={16} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
