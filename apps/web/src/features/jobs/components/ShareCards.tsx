// An open job's tech share in the panel's Money part (B296, B374), the "Tech share for this job"
// card (design jobs-job-drawer-tech-share-row-change, Figma 223:11916) and the footer's Cancel and
// Save share while it is open.
import { Button, type DrawerFact, RowButton, TextLink } from "@jovi/ui/web";
import { type CSSProperties, type ReactNode, type Ref, useEffect, useRef } from "react";
import { t } from "../../../i18n";
import { muted, OffReason, PercentStepper, text } from "../../ui";
import type { ShareChangeView, ShareRowView } from "../hooks/use-job-share";
import { card, cardTitle, line } from "./cards";

const column: CSSProperties = { display: "flex", flexDirection: "column", gap: "var(--space-xs)" };
/** Tech share: "35%" and Change; the words alone when an owner has the job; no number while loading; the couldn't-load line and Try again. */
export function shareFact(
  row: ShareRowView,
  onChange: (() => void) | null,
  changeRef: Ref<HTMLSpanElement>,
): DrawerFact {
  const label = t("jobs.money.share");
  if (row.state === "loading") return { label, value: null };
  if (row.state === "noSplit") return { label, value: t("jobs.share.noSplit") };
  if (row.state === "error") {
    return {
      label,
      value: (
        <>
          {t("jobs.share.error")} <TextLink onClick={row.onRetry}>{t("ui.error.retry")}</TextLink>
        </>
      ),
    };
  }
  return {
    label,
    value: (
      <span
        ref={changeRef}
        style={{ display: "inline-flex", gap: "var(--space-md)", alignItems: "center" }}
      >
        {t("jobs.money.percent", { percent: row.percent })}{" "}
        {onChange ? <RowButton onClick={onChange}>{t("jobs.money.change")}</RowButton> : null}
      </span>
    ),
  };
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
  // Change, which had the focus, is gone: it goes on to the picked choice.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  }, []);
  return (
    <div ref={box} style={{ ...card, marginBlockStart: "var(--space-md)" }}>
      <div>
        <h4 style={cardTitle}>{t("jobs.share.title")}</h4>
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
    </div>
  );
}

/** Cancel drops the pick and sends nothing; Save share is on for a pick other than the saved one. */
export function ShareFooter({ change }: { change: ShareChangeView }) {
  return (
    <>
      {change.canSave || change.saving ? null : <OffReason>{t("jobs.share.missing")}</OffReason>}
      <Button variant="secondary" size="sm" onClick={change.onCancel}>
        {t("jobs.share.cancel")}
      </Button>
      <Button
        size="sm"
        onClick={change.onSave}
        disabled={!change.canSave}
        loading={change.saving}
        loadingLabel={t("working.saving")}
      >
        {t("jobs.share.save")}
      </Button>
    </>
  );
}
