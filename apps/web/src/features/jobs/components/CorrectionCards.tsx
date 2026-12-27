// "Correct the amount" in the job panel (B240, behind its button since B374): the saved money, the
// form (design jobs-job-drawer-correct-amount, Figma 212:10152) and the footer's Cancel and Save.
import { type JobListItem, MAX_CORRECTION_REASON } from "@jovi/shared";
import { Button, TextLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import {
  ErrorState,
  Icon,
  LoadingState,
  muted,
  OffReason,
  PercentStepper,
  TextField,
  text,
} from "../../ui";
import { changeLines, correctionInfo, type MoneyLine, moneyCard, reasonHint } from "../correction";
import type { CorrectionView } from "../hooks/use-correction";
import { card, cardTitle, line, pairLine } from "./cards";

type Shown = Extract<CorrectionView, { shown: true }>;

const strong = { color: "var(--color-ink)", fontWeight: 600 } as const;

export function CorrectionCards({
  job,
  correction,
  timeZone,
}: {
  job: JobListItem;
  correction: Shown;
  timeZone: string;
}) {
  const { preview } = correction;
  if (preview.state === "loading") return <LoadingState label={t("jobs.money.loading")} />;
  if (preview.state === "error") {
    return (
      <ErrorState
        title={t("jobs.money.error")}
        body={t("jobs.money.errorBody")}
        onRetry={preview.onRetry}
      />
    );
  }
  const money = moneyCard(job, preview.preview, timeZone);
  const changes = changeLines(job, preview.preview);
  return (
    <>
      <section style={card}>
        <div>
          <h3 style={cardTitle}>{t("jobs.money.title")}</h3>
          {money.closed ? (
            <p style={{ ...line, ...muted, ...text("caption") }}>{money.closed}</p>
          ) : null}
        </div>
        {money.lines.map((one) =>
          one.kind === "share" ? (
            <ShareLine key={one.kind} line={one} correction={correction} />
          ) : (
            <p key={one.kind} style={pairLine}>
              <span style={muted}>{one.label}</span>
              <span style={strong}>{one.value}</span>
            </p>
          ),
        )}
      </section>
      <section style={card}>
        <div>
          <h3 style={cardTitle}>{t("jobs.correct.formTitle")}</h3>
          <p style={{ ...line, ...muted, ...text("caption") }}>{t("jobs.correct.hint")}</p>
        </div>
        <TextField
          label={t("jobs.correct.amount")}
          value={correction.amount}
          onChange={correction.onAmount}
          inputMode="decimal"
          placeholder={money.lines[0]?.value}
          error={correction.amountInvalid ? t("jobs.correct.amountInvalid") : undefined}
        />
        <TextField
          label={t("priced.tax")}
          value={correction.tax}
          onChange={correction.onTax}
          inputMode="decimal"
          placeholder={t("priced.noTax")}
          error={correction.taxInvalid ? t("priced.problem.tax") : undefined}
        />
        <TextField
          label={t("jobs.correct.reason")}
          value={correction.reason}
          onChange={correction.onReason}
          maxLength={MAX_CORRECTION_REASON}
          hint={reasonHint(job)}
        />
        {changes.length > 0 ? (
          <div
            style={{
              display: "grid",
              gap: "var(--space-xs)",
              padding: "var(--space-md)",
              borderRadius: "var(--radius-md)",
              background: "var(--color-surface)",
            }}
          >
            {changes.map((one) => (
              <p key={one.label} style={pairLine}>
                <span style={muted}>{one.label}</span>
                <span style={strong}>{one.change}</span>
              </p>
            ))}
          </div>
        ) : null}
        <p
          style={{
            ...line,
            display: "flex",
            alignItems: "center",
            gap: "var(--space-sm)",
            padding: "var(--space-sm) var(--space-md)",
            borderRadius: "var(--radius-md)",
            background: "var(--color-accent-soft)",
            color: "var(--color-ink)",
            ...text("subhead"),
          }}
        >
          <span style={{ display: "flex", color: "var(--color-accent)" }}>
            <Icon name="info" size={16} />
          </span>
          {correctionInfo(job)}
        </p>
        {correction.failed ? (
          <p role="alert" style={{ ...line, ...text("subhead"), color: "var(--color-danger)" }}>
            {correction.failed}
          </p>
        ) : null}
      </section>
    </>
  );
}

/** Tech share: "<percent>%" and Change, or the whole-percent stepper once Change is pressed (B260). */
function ShareLine({ line: one, correction }: { line: MoneyLine; correction: Shown }) {
  if (correction.percent === null) {
    return (
      <p style={pairLine}>
        <span style={muted}>{one.label}</span>
        <span style={{ display: "flex", gap: "var(--space-sm)", alignItems: "baseline" }}>
          <span style={strong}>{one.value}</span>
          <TextLink onClick={correction.onChangePercent}>{t("jobs.money.change")}</TextLink>
        </span>
      </p>
    );
  }
  return (
    <div style={pairLine}>
      <span style={{ display: "grid" }}>
        <span style={muted}>{one.label}</span>
        <span style={{ ...muted, ...text("caption") }}>{t("ui.percent.hint")}</span>
      </span>
      <PercentStepper
        percent={correction.percent}
        onStep={correction.onStepPercent}
        disabled={correction.saving}
      />
    </div>
  );
}

/** Cancel goes back to the job and sends nothing; Save correction is on for a new valid amount and a reason. */
export function CorrectionFooter({ correction }: { correction: Shown }) {
  return (
    <>
      {correction.missing ? (
        <OffReason>{t(`jobs.correct.missing.${correction.missing}`)}</OffReason>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        onClick={correction.onBack}
        disabled={correction.saving}
      >
        {t("jobs.correct.cancel")}
      </Button>
      <Button
        size="sm"
        onClick={correction.onSave}
        disabled={!correction.canSave}
        loading={correction.saving}
        loadingLabel={t("working.saving")}
      >
        {t("jobs.correct.save")}
      </Button>
    </>
  );
}
