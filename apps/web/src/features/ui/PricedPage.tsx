// The page of an estimate or an invoice while it is made, in the new look (B959, picture 40): where it goes, its options
// as lines that open, and the bar with the one button. Spec: agent-os/specs/2026-12-28-1400-servlex-look
import { basisPointsOfText, firstNameOf } from "@jovi/shared";
import { Button, Input, RowButton, Textarea } from "@jovi/ui/web";
import { type ReactNode, useState } from "react";
import { t } from "../../i18n";
import type { PricedFields } from "./PricedFields";
import { pricedProblemText } from "./priced";
import { SideCard } from "./SideCard";
import { text } from "./styles";
import type { EmailField } from "./use-email-field";
import "./priced.css";

const strong = { ...text("callout"), margin: 0, fontWeight: 600 } as const;
const quiet = { ...text("subhead"), margin: 0, color: "var(--color-text-secondary)" } as const;
const plain = { ...text("callout"), margin: 0, overflowWrap: "anywhere" } as const;

const nameOf = (customer: { name: string | null } | null) =>
  customer?.name ? firstNameOf(customer.name) : null;

/** Around the whole page: the bar stands at the bottom of the window. */
export const PricedPage = ({ children }: { children: ReactNode }) => (
  <div className="priced-page">{children}</div>
);

export function WhereToSend({
  customer,
  email,
  field,
}: {
  customer: { name: string | null } | null;
  /** null: the customer has none; undefined: not known. */
  email: string | null | undefined;
  field: EmailField;
}) {
  const name = nameOf(customer);
  const label = name ? t("priced.emailOf", { name }) : t("priced.email");
  return (
    <SideCard title={t("priced.where")}>
      {customer === null ? <p style={quiet}>{t("jobs.detail.noAccess")}</p> : null}
      {field.needs ? (
        <p style={quiet}>
          {t(field.isOpen ? "priced.noEmailYet" : "priced.noEmailAsk", {
            name: name ?? t("priced.customer"),
          })}
        </p>
      ) : email ? (
        <p style={plain}>{email}</p>
      ) : null}
      {field.isOpen ? (
        <Input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          label={label}
          hideLabel
          placeholder={label}
          value={field.typed}
          onChange={({ target }) => field.onType(target.value)}
          // Saved with Send or Enter, not on leaving the field: a slip can still be fixed.
          onKeyDown={({ key }) => key === "Enter" && void field.save()}
          error={field.problem ?? undefined}
        />
      ) : null}
    </SideCard>
  );
}

/** One option: what it says now, and its field once Change is pressed or it has a problem. */
export function OptionLine({
  title,
  value,
  isEmpty = false,
  isWrong,
  children,
}: {
  title: string;
  value: string;
  /** Nothing is said yet: Add, not Change. */
  isEmpty?: boolean;
  isWrong: boolean;
  children: ReactNode;
}) {
  const [isOpen, setOpen] = useState(false);
  if (isOpen || isWrong) return <div className="priced-option">{children}</div>;
  const word = t(isEmpty ? "priced.add" : "priced.change");
  return (
    <div className="priced-option">
      <div style={{ flex: 1, minInlineSize: 0 }}>
        <p style={strong}>{title}</p>
        <p style={{ ...quiet, overflowWrap: "anywhere" }}>{value}</p>
      </div>
      <RowButton
        icon={isEmpty ? "plus" : "pencil"}
        aria-label={`${word}, ${title}`}
        onClick={() => setOpen(true)}
      >
        {word}
      </RowButton>
    </div>
  );
}

export const OptionLines = ({ children }: { children: ReactNode }) => (
  <div className="priced-options">{children}</div>
);

/** "0%" is no tax too. */
const isNoTax = (typed: string) => basisPointsOfText(typed) === 0;

export function TaxAndNoteLines({
  fields: { form, problems, onField },
  customer,
}: {
  fields: PricedFields;
  customer: { name: string | null } | null;
}) {
  const error = (field: "taxPercent" | "note") =>
    problems[field] && pricedProblemText(field, problems[field]);
  const name = nameOf(customer);
  const noteTitle = name ? t("priced.noteTo", { name }) : t("priced.note");
  return (
    <>
      <OptionLine
        title={t("priced.tax")}
        value={isNoTax(form.taxPercent) ? t("priced.none") : form.taxPercent.trim()}
        isWrong={Boolean(problems.taxPercent)}
      >
        <Input
          name="taxPercent"
          data-field="taxPercent"
          label={t("priced.taxPercent")}
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          placeholder={t("priced.noTax")}
          value={form.taxPercent}
          onChange={({ target }) => onField("taxPercent", { taxPercent: target.value })}
          error={error("taxPercent")}
        />
      </OptionLine>
      <OptionLine
        title={noteTitle}
        value={form.note.trim() || t("priced.noteHint")}
        isEmpty={form.note.trim() === ""}
        isWrong={Boolean(problems.note)}
      >
        <Textarea
          name="note"
          data-field="note"
          label={noteTitle}
          autoFocus
          value={form.note}
          onChange={({ target }) => onField("note", { note: target.value })}
          error={error("note")}
        />
      </OptionLine>
    </>
  );
}

export type DraftState = {
  hasItems: boolean;
  /** Something typed isn't saved. */
  isUnsaved: boolean;
  /** No field has a problem. */
  isReady: boolean;
  /** The last save was refused, or someone else saved it. */
  isStopped: boolean;
  isNew: boolean;
  online: boolean;
};

/** What the bar says about the draft. */
export function draftLine(draft: DraftState): string {
  const { hasItems, isUnsaved, isReady, isStopped, isNew, online } = draft;
  if (!isUnsaved) return t(isNew ? "priced.savesItself" : "priced.saved");
  if (!online) return t("priced.savesLater");
  if (!hasItems) return t("priced.savesItself");
  return t(isReady && !isStopped ? "priced.saving" : "priced.notSaved");
}

/** The one button says what is missing; with everything there it is blue. */
export function SendBar({
  draft,
  email,
  customer,
  isOff,
  onSend,
}: {
  draft: DraftState;
  email: EmailField;
  customer: { name: string | null } | null;
  isOff: boolean;
  onSend: () => void;
}) {
  const name = nameOf(customer);
  const missing = !draft.hasItems
    ? t("priced.needsItem")
    : email.needs && email.typed.trim() === ""
      ? t("priced.needsEmail")
      : null;
  return (
    <div className="priced-bar">
      <p role="status" style={{ ...quiet, flex: 1 }}>
        {draftLine(draft)}
      </p>
      {missing ? (
        <Button variant="secondary" disabled>
          {missing}
        </Button>
      ) : (
        <Button
          disabled={isOff || !draft.online}
          onClick={() =>
            void email.save().then((isThere) => {
              if (isThere) onSend();
            })
          }
        >
          {name ? t("priced.sendToName", { name }) : t("priced.send")}
        </Button>
      )}
    </div>
  );
}
