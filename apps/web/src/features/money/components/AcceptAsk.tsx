// The questions drawer's answer view (B241, design Money / Fix request / Accept and pay, Figma
// 222:11034): the ask card with the saved money, then the Accept and pay card. No Reply (issue 282).
import type { FixRequest } from "@jovi/shared";
import { Button } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import {
  cardStyle,
  ErrorState,
  Icon,
  LoadingState,
  muted,
  OffReason,
  TextField,
  text,
} from "../../ui";
import { type AnswerLine, askedLine, changeLines, nowLines, reasonName } from "../accept";
import type { AcceptView } from "../hooks/use-accept";
import { askBlock } from "../questions";

const line = { margin: 0 } as const;
const pairLine = {
  ...line,
  display: "flex",
  justifyContent: "space-between",
  gap: "var(--space-md)",
  ...text("body"),
} as const;
const strong = { color: "var(--color-ink)", fontWeight: 600 } as const;

function Pair({ one }: { one: AnswerLine }) {
  return (
    <p style={pairLine}>
      <span style={muted}>{one.label}</span>
      <span style={strong}>{one.value}</span>
    </p>
  );
}

/** The ask: job, when asked, reason, the tech's note and, once the preview answers, the saved money. */
function AskCard({
  ask,
  accept,
  timeZone,
}: {
  ask: FixRequest;
  accept: AcceptView;
  timeZone: string;
}) {
  const block = askBlock(ask, timeZone);
  const { preview } = accept;
  return (
    <section style={cardStyle}>
      <p style={{ ...line, ...text("headline"), color: "var(--color-ink)" }}>{block.detail}</p>
      <p style={{ ...line, ...muted, ...text("caption") }}>{askedLine(ask, timeZone)}</p>
      <Pair one={{ label: t("money.accept.reason"), value: reasonName(ask) }} />
      <p style={{ ...line, ...text("body"), color: "var(--color-ink)" }}>{block.note}</p>
      {preview.state === "ready"
        ? nowLines(ask, preview.preview).map((one) => <Pair key={one.label} one={one} />)
        : null}
    </section>
  );
}

/** The Accept and pay card: hint, New amount, the new split and what saving does. */
function AcceptCard({ ask, accept }: { ask: FixRequest; accept: AcceptView }) {
  const { preview } = accept;
  if (preview.state === "loading") return <LoadingState label={t("money.accept.loading")} />;
  if (preview.state === "error") {
    return <ErrorState title={t("money.accept.error")} onRetry={preview.onRetry} />;
  }
  const changes = changeLines(ask, preview.preview);
  return (
    <section style={cardStyle}>
      <div>
        <h3 style={{ ...line, ...text("headline") }}>{t("money.accept.title")}</h3>
        <p style={{ ...line, ...muted, ...text("caption") }}>{t("money.accept.hint")}</p>
      </div>
      <TextField
        label={t("money.accept.amount")}
        value={accept.amount}
        onChange={accept.onAmount}
        inputMode="decimal"
        placeholder={nowLines(ask, preview.preview)[0]?.value}
        error={accept.amountInvalid ? t("money.accept.amountInvalid") : undefined}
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
            <Pair key={one.label} one={one} />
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
        {t("money.accept.info", { name: personName(ask.techName) })}
      </p>
      {accept.failed ? (
        <p role="alert" style={{ ...line, ...text("subhead"), color: "var(--color-danger)" }}>
          {accept.failed}
        </p>
      ) : null}
    </section>
  );
}

/** The answer view's body. */
export function AcceptAsk({
  ask,
  accept,
  timeZone,
}: {
  ask: FixRequest;
  accept: AcceptView;
  timeZone: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      <AskCard ask={ask} accept={accept} timeZone={timeZone} />
      <AcceptCard ask={ask} accept={accept} />
    </div>
  );
}

/** Cancel sends nothing; Accept and pay is on for a new valid amount, off while saving. */
export function AcceptFooter({ accept, onCancel }: { accept: AcceptView; onCancel: () => void }) {
  return (
    <>
      {accept.amount.trim() === "" ? <OffReason>{t("money.accept.missing")}</OffReason> : null}
      <Button variant="secondary" size="sm" onClick={onCancel}>
        {t("money.accept.cancel")}
      </Button>
      <Button
        size="sm"
        onClick={accept.onSend}
        disabled={!accept.canSend}
        loading={accept.saving}
        loadingLabel={t("working.saving")}
      >
        {t("money.accept.send")}
      </Button>
    </>
  );
}
