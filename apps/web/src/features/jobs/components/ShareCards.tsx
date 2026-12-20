// An open job's Money card with the Tech share row (B296, design jobs-job-drawer-tech-share-row,
// Figma 222:12213), the "Tech share for this job" card (-change, Figma 223:11916) and the
// drawer's Cancel / Save share while it is open.
import type { CSSProperties, ReactNode } from "react";
import { t } from "../../../i18n";
import { Button, muted, PercentStepper, text } from "../../ui";
import type { ShareChangeView, ShareRowView } from "../hooks/use-job-share";
import { card, cardTitle, line, pairLine } from "./cards";

const strong: CSSProperties = { color: "var(--color-ink)", fontWeight: 600 };
const column: CSSProperties = { display: "flex", flexDirection: "column", gap: "var(--space-xs)" };
const linkStyle: CSSProperties = {
  border: "none",
  background: "none",
  padding: 0,
  color: "var(--color-accent)",
  cursor: "pointer",
  ...text("subhead"),
};

/** "<percent>%" and Change; no number while loading; the couldn't-load line and Try again. */
function ShareRow({ row, onChange }: { row: ShareRowView; onChange: (() => void) | null }) {
  let value: ReactNode = null;
  if (row.state === "ready") {
    value = (
      <span style={{ display: "flex", gap: "var(--space-sm)", alignItems: "baseline" }}>
        <span style={strong}>{t("jobs.money.percent", { percent: row.percent })}</span>
        {onChange ? (
          <button type="button" onClick={onChange} style={linkStyle}>
            {t("jobs.money.change")}
          </button>
        ) : null}
      </span>
    );
  }
  return (
    <>
      <p style={pairLine}>
        <span style={muted}>{t("jobs.money.share")}</span>
        {value}
      </p>
      {row.state === "error" ? (
        <p style={{ ...pairLine, alignItems: "center" }}>
          <span style={muted}>{t("jobs.share.error")}</span>
          <button type="button" onClick={row.onRetry} style={linkStyle}>
            {t("ui.error.retry")}
          </button>
        </p>
      ) : null}
    </>
  );
}

/** Money: "Set when the job is closed", Price (none without a quoted price) and Tech share. */
export function ShareMoneyCard({
  row,
  price,
  onChange,
}: {
  row: ShareRowView;
  price: string | null;
  /** null while the change card is open. */
  onChange: (() => void) | null;
}) {
  return (
    <section style={card}>
      <div>
        <h3 style={cardTitle}>{t("jobs.money.title")}</h3>
        <p style={{ ...line, ...muted, ...text("caption") }}>{t("jobs.share.sub")}</p>
      </div>
      {price === null ? null : (
        <p style={pairLine}>
          <span style={muted}>{t("jobs.share.price")}</span>
          <span style={strong}>{price}</span>
        </p>
      )}
      <ShareRow row={row} onChange={onChange} />
    </section>
  );
}

const choiceStyle = (picked: boolean): CSSProperties => ({
  display: "flex",
  alignItems: "center",
  gap: "var(--space-md)",
  padding: "var(--space-md)",
  borderRadius: "var(--radius-md)",
  border: `1px solid ${picked ? "var(--color-accent)" : "var(--color-separator)"}`,
  background: picked ? "var(--color-accent-soft)" : "var(--color-background)",
});

function Choice({
  picked,
  disabled,
  onPick,
  title,
  detail,
  children,
}: {
  picked: boolean;
  disabled: boolean;
  onPick: () => void;
  title: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <div style={choiceStyle(picked)}>
      <label style={{ display: "flex", gap: "var(--space-md)", alignItems: "center", flex: 1 }}>
        <input
          type="radio"
          name="job-share"
          checked={picked}
          disabled={disabled}
          onChange={onPick}
        />
        <span style={column}>
          <span style={text("headline")}>{title}</span>
          <span style={muted}>{detail}</span>
        </span>
      </label>
      {children}
    </div>
  );
}

/** Business default or a custom whole percent with − and +, same rules as the member drawer. */
export function ShareChangeCard({ change }: { change: ShareChangeView }) {
  const { choice, saving } = change;
  return (
    <section style={card}>
      <div>
        <h3 style={cardTitle}>{t("jobs.share.title")}</h3>
        <p style={{ ...line, ...muted, ...text("caption") }}>{t("jobs.share.body")}</p>
      </div>
      <Choice
        picked={choice.kind === "default"}
        disabled={saving}
        onPick={change.onPickDefault}
        title={t("jobs.share.default")}
        detail={t("jobs.money.percent", { percent: change.followPercent })}
      />
      <Choice
        picked={choice.kind === "custom"}
        disabled={saving}
        onPick={change.onPickCustom}
        title={t("jobs.share.custom")}
        detail={t("ui.percent.hint")}
      >
        {choice.kind === "custom" ? (
          <PercentStepper percent={choice.percent} onStep={change.onStep} disabled={saving} />
        ) : null}
      </Choice>
      {change.failed ? (
        <p role="alert" style={{ ...line, ...text("subhead"), color: "var(--color-danger)" }}>
          {change.failed}
        </p>
      ) : null}
    </section>
  );
}

/** Cancel drops the pick and sends nothing; Save share is on for a pick other than the saved one. */
export function ShareFooter({ change }: { change: ShareChangeView }) {
  return (
    <>
      <Button variant="ghost" onPress={change.onCancel}>
        {t("jobs.share.cancel")}
      </Button>
      <Button onPress={change.onSave} disabled={!change.canSave}>
        {t("jobs.share.save")}
      </Button>
    </>
  );
}
