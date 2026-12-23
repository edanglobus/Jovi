// The cards beside the items (Figma 309:2705): who it is for, its options, and the customer's answer.
import type { Estimate, EstimateDecision, JobDetail } from "@jovi/shared";
import { Button, Card, FormNote, Input, Textarea } from "@jovi/ui/web";
import { type CSSProperties, type ReactNode, useId } from "react";
import { t } from "../../../i18n";
import { muted, text } from "../../ui";
import { dayText, problemText } from "../estimates";
import type { EstimateEditor } from "../hooks/use-estimate-editor";

const line: CSSProperties = { ...text("callout"), margin: 0, overflowWrap: "anywhere" };
const quiet: CSSProperties = { ...line, color: "var(--color-text-secondary)" };

function SideCard({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <Card role="group" aria-labelledby={titleId} className="p-6">
      <h2 id={titleId} style={{ ...text("headline"), margin: 0 }}>
        {title}
      </h2>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-md)",
          marginBlockStart: "var(--space-md)",
        }}
      >
        {children}
      </div>
    </Card>
  );
}

/** Who it goes to. With no email the owner reads why "Send by email" is off. */
export function CustomerCard({
  customer,
  email,
  isDraft,
  needsEmail,
}: {
  customer: JobDetail["customer"];
  email: string | null | undefined;
  isDraft: boolean;
  needsEmail: boolean;
}) {
  return (
    <SideCard title={isDraft ? t("estimates.sendTo") : t("estimates.customer")}>
      {customer?.name ? <p style={{ ...line, fontWeight: 600 }}>{customer.name}</p> : null}
      {email ? <p style={quiet}>{email}</p> : null}
      {customer ? (
        <p style={quiet}>{customer.address}</p>
      ) : (
        <p style={quiet}>{t("jobs.detail.noAccess")}</p>
      )}
      {needsEmail ? <FormNote>{t("estimates.noEmail")}</FormNote> : null}
    </SideCard>
  );
}

export function OptionsCard({ editor }: { editor: EstimateEditor }) {
  const { form, problems, onField } = editor;
  const error = (field: "taxPercent" | "validDays" | "note") =>
    problems[field] && problemText(field, problems[field]);
  return (
    <>
      <SideCard title={t("estimates.options")}>
        <Input
          name="validDays"
          data-field="validDays"
          label={t("estimates.validFor")}
          inputMode="numeric"
          autoComplete="off"
          end={<span style={muted}>{t("estimates.days")}</span>}
          value={form.validDays}
          onChange={(event) => onField("validDays", { ...form, validDays: event.target.value })}
          error={error("validDays")}
        />
        <Input
          name="taxPercent"
          data-field="taxPercent"
          label={t("estimates.tax")}
          inputMode="decimal"
          autoComplete="off"
          placeholder={t("estimates.noTax")}
          value={form.taxPercent}
          onChange={(event) => onField("taxPercent", { ...form, taxPercent: event.target.value })}
          error={error("taxPercent")}
        />
        <Textarea
          name="note"
          data-field="note"
          label={t("estimates.note")}
          value={form.note}
          onChange={(event) => onField("note", { ...form, note: event.target.value })}
          error={error("note")}
        />
      </SideCard>
      <FormNote>{t("estimates.freezes")}</FormNote>
    </>
  );
}

/** A frozen estimate's days, how it was decided, and the note. */
export function DetailsCard({ estimate, timeZone }: { estimate: Estimate; timeZone: string }) {
  const { status, sentAt, validUntil, decidedAt, decidedHow, note } = estimate;
  const day = (at: string) => dayText(at, timeZone);
  const isDecided = (status === "approved" || status === "declined") && decidedAt;
  return (
    <SideCard title={t("estimates.details")}>
      {sentAt ? <Fact name={t("estimates.sent")}>{day(sentAt)}</Fact> : null}
      {validUntil ? <Fact name={t("estimates.validUntil")}>{day(validUntil)}</Fact> : null}
      {isDecided ? (
        <Fact name={t(`estimates.status.${status}`)}>
          {decidedHow
            ? t("estimates.decided", { day: day(decidedAt), how: t(`estimates.how.${decidedHow}`) })
            : day(decidedAt)}
        </Fact>
      ) : null}
      {note ? (
        <div>
          <p style={quiet}>{t("estimates.note")}</p>
          <p style={{ ...line, whiteSpace: "pre-wrap" }}>{note}</p>
        </div>
      ) : null}
    </SideCard>
  );
}

function Fact({ name, children }: { name: string; children: string }) {
  return (
    <p
      style={{
        ...line,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "space-between",
        columnGap: "var(--space-lg)",
      }}
    >
      <span style={{ color: "var(--color-text-secondary)" }}>{name}</span> <span>{children}</span>
    </p>
  );
}

/** The customer said yes or no some other way: the owner marks it by hand (B385). */
export function AnswerCard({
  canDecide,
  onDecision,
}: {
  canDecide: boolean;
  onDecision: (decision: EstimateDecision) => void;
}) {
  return (
    <SideCard title={t("estimates.answer")}>
      <p style={quiet}>{t("estimates.answerBody")}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-sm)" }}>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canDecide}
          onClick={() => onDecision("approved")}
        >
          {t("estimates.markApproved")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canDecide}
          onClick={() => onDecision("declined")}
        >
          {t("estimates.markDeclined")}
        </Button>
      </div>
    </SideCard>
  );
}
