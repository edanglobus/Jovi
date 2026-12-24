// The cards beside the items (Figma 309:2705): who it is for, its options, its details and the customer's answer.
import type { Estimate, EstimateDecision, JobDetail } from "@jovi/shared";
import { Button, FormNote, Input } from "@jovi/ui/web";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { CustomerCard, muted, SideCard, TaxAndNote, text } from "../../ui";
import { dayText, problemText } from "../estimates";
import type { EstimateEditor } from "../hooks/use-estimate-editor";

const line: CSSProperties = { ...text("callout"), margin: 0, overflowWrap: "anywhere" };
const quiet: CSSProperties = { ...line, color: "var(--color-text-secondary)" };

/** Who it goes to. With no email the owner reads why "Send by email" is off. */
export function SendToCard({
  editor: { isEditing, actions, refusedEmail },
  customer,
  email,
}: {
  editor: EstimateEditor;
  customer: JobDetail["customer"];
  email: string | null | undefined;
}) {
  const needsEmail = actions.includes("send") && (email === null || refusedEmail);
  return (
    <CustomerCard
      title={t(isEditing ? "priced.sendTo" : "estimates.customer")}
      customer={customer}
      email={email}
      noEmail={needsEmail ? t("estimates.noEmail") : null}
    />
  );
}

export function OptionsCard({ editor }: { editor: EstimateEditor }) {
  const { form, problems, onField } = editor;
  return (
    <>
      <SideCard title={t("priced.options")}>
        <Input
          name="validDays"
          data-field="validDays"
          label={t("estimates.validFor")}
          inputMode="numeric"
          autoComplete="off"
          end={<span style={muted}>{t("estimates.days")}</span>}
          value={form.validDays}
          onChange={(event) => onField("validDays", { validDays: event.target.value })}
          error={problems.validDays && problemText("validDays", problems.validDays)}
        />
        <TaxAndNote fields={editor} />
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
          <p style={quiet}>{t("priced.note")}</p>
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
