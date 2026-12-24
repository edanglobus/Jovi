import type { Balance } from "@jovi/shared";
import { Button, Drawer, DrawerAmount } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import { ErrorState, LoadingState, muted, text } from "../../ui";
import type { LinesView } from "../hooks/use-money";
import type { SettleView } from "../hooks/use-settle";
import { amountText, techLabel } from "../money";
import { LineList } from "./LineList";
import { SettleConfirm } from "./SettleConfirm";

function Lines({
  lines,
  timeZone,
  hasPrimary,
}: {
  lines: LinesView;
  timeZone: string;
  /** Close week or the confirm step shows its primary button. */
  hasPrimary: boolean;
}) {
  if (lines.state === "loading") return <LoadingState label={t("money.lines.loading")} />;
  if (lines.state === "error") {
    return (
      <ErrorState
        title={t("money.lines.error")}
        onRetry={lines.onRetry}
        retryVariant={hasPrimary ? "secondary" : "primary"}
      />
    );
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
          <Button variant="secondary" size="sm" onClick={() => lines.onMore()}>
            {t("ui.error.retry")}
          </Button>
        </div>
      ) : lines.hasMore ? (
        <div>
          <Button variant="tertiary" size="sm" onClick={() => lines.onMore()}>
            {t("money.lines.more")}
          </Button>
        </div>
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
  returnTo,
}: {
  tech: Balance;
  lines: LinesView;
  settle: SettleView;
  timeZone: string;
  /** settlement.manage in the business; display only. */
  canSettle: boolean;
  canSend: boolean;
  onClose: () => void;
  returnTo: () => HTMLElement | null;
}) {
  const name = personName(tech.techName);
  const words = settle.confirming?.techId === tech.techId ? settle.confirming.words : null;
  const note = settle.note?.techId === tech.techId ? settle.note.text : null;
  const showClose = canSettle && tech.balanceCents !== 0 && !words;
  return (
    <Drawer
      open
      modal={false}
      subject={tech.techId}
      title={name}
      closeLabel={t("ui.close")}
      returnTo={returnTo}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      footer={
        showClose ? (
          <Button size="sm" onClick={() => settle.open(tech)}>
            {t("money.closeWeek")}
          </Button>
        ) : undefined
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
        <div>
          <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>
            {techLabel(tech.balanceCents, name)}
          </p>
          <DrawerAmount>{amountText(tech.balanceCents)}</DrawerAmount>
        </div>
        {note ? (
          <p role="status" style={muted}>
            {note}
          </p>
        ) : null}
        {words && canSettle ? (
          <SettleConfirm words={words} settle={settle} canSend={canSend} />
        ) : null}
        <Lines
          lines={lines}
          timeZone={timeZone}
          hasPrimary={showClose || (canSettle && words !== null)}
        />
      </div>
    </Drawer>
  );
}
