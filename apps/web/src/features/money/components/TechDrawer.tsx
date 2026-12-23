import type { Balance } from "@jovi/shared";
import { personName, t } from "../../../i18n";
import { Button, Drawer, ErrorState, LoadingState, muted, text } from "../../ui";
import type { LinesView } from "../hooks/use-money";
import type { SettleView } from "../hooks/use-settle";
import { amountText, techLabel } from "../money";
import { LineList } from "./LineList";
import { SettleConfirm } from "./SettleConfirm";

function Lines({ lines, timeZone }: { lines: LinesView; timeZone: string }) {
  if (lines.state === "loading") return <LoadingState label={t("money.lines.loading")} />;
  if (lines.state === "error") {
    return <ErrorState title={t("money.lines.error")} onRetry={lines.onRetry} />;
  }
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
      {lines.entries.length > 0 ? (
        <>
          <h3 style={{ ...muted, ...text("caption") }}>{t("money.lines.title")}</h3>
          <LineList entries={lines.entries} timeZone={timeZone} />
        </>
      ) : null}
      {lines.state === "more_failed" ? (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <span role="alert" style={muted}>
            {t("money.lines.moreError")}
          </span>
          <Button variant="ghost" onPress={lines.onMore}>
            {t("ui.error.retry")}
          </Button>
        </div>
      ) : lines.hasMore ? (
        <Button variant="ghost" onPress={lines.onMore}>
          {t("money.lines.more")}
        </Button>
      ) : null}
    </section>
  );
}

/** One tech beside the table: who owes whom, the open lines, and Close week with its confirm step. */
export function TechDrawer({
  tech,
  lines,
  settle,
  timeZone,
  canSettle,
  canSend,
  onClose,
}: {
  tech: Balance | undefined;
  lines: LinesView;
  settle: SettleView;
  timeZone: string | null;
  /** settlement.manage in the business; display only. */
  canSettle: boolean;
  canSend: boolean;
  onClose: () => void;
}) {
  if (!tech || timeZone === null) return null;
  const name = personName(tech.techName);
  const words = settle.confirming?.techId === tech.techId ? settle.confirming.words : null;
  const note = settle.note?.techId === tech.techId ? settle.note.text : null;
  const showClose = canSettle && tech.balanceCents !== 0 && !words;
  return (
    <Drawer
      open
      title={name}
      onClose={onClose}
      footer={
        showClose ? (
          <Button onPress={() => settle.open(tech)}>{t("money.closeWeek")}</Button>
        ) : undefined
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
        <div>
          <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>
            {techLabel(tech.balanceCents, name)}
          </p>
          <p style={{ ...text("title1"), margin: 0, color: "var(--color-ink)" }}>
            {amountText(tech.balanceCents)}
          </p>
        </div>
        {note ? (
          <p role="status" style={muted}>
            {note}
          </p>
        ) : null}
        {words && canSettle ? (
          <SettleConfirm words={words} settle={settle} canSend={canSend} />
        ) : null}
        <Lines lines={lines} timeZone={timeZone} />
      </div>
    </Drawer>
  );
}
