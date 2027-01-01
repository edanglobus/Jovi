// The fields an estimate's and an invoice's form share (B334, B562): the items, the tax and the note.
import {
  EMPTY_PRICED_LINE,
  estimateLimits,
  type PricedForm,
  type PricedFormField,
  type PricedFormLine,
  type PricedFormProblems,
  typedAmounts,
} from "@jovi/shared";
import { Button, Input, type LineItem, LineItems, Textarea } from "@jovi/ui/web";
import { t } from "../../i18n";
import {
  centsText,
  itemLabels,
  liveLabels,
  liveTotals,
  pricedProblemText,
  pricedTotals,
} from "./priced";

/** What `useTypedForm` gives, as far as these fields need it. */
export type PricedFields = {
  form: PricedForm;
  problems: PricedFormProblems;
  onField: (field: PricedFormField, parts: Partial<PricedForm>) => void;
  onLines: (lines: PricedFormLine[], focus: number) => void;
};
type Saved = Parameters<typeof pricedTotals>[0] & {
  lines: readonly { totalCents: number | null }[];
};

/** The items as fields. `saved`: whose amounts still fit what is typed; null: they don't. */
export function PricedItems({
  fields,
  saved,
  isStale,
  isLive = false,
}: {
  fields: PricedFields;
  saved: Saved | null;
  /** The amounts come with the next save. */
  isStale: boolean;
  /** The new look: the amounts count while you type (B959). */
  isLive?: boolean;
}) {
  if (isLive) return <LiveItems fields={fields} />;
  return (
    <LineItems
      label={t("priced.items")}
      labels={itemLabels()}
      rows={formRows(fields, saved)}
      add={<AddItem fields={fields} />}
      totals={pricedTotals(saved)}
      {...(isStale && { note: t("priced.saveForTotal") })}
    />
  );
}

function LiveItems({ fields }: { fields: PricedFields }) {
  const typed = typedAmounts(fields.form);
  return (
    <LineItems
      label={t("priced.items")}
      labels={liveLabels()}
      rows={formRows(fields, {
        ...typed,
        lines: typed.lineCents.map((totalCents) => ({ totalCents })),
      })}
      add={<AddItem fields={fields} label={t("priced.addAnItem")} />}
      totals={liveTotals(typed)}
    />
  );
}

function formRows(fields: PricedFields, saved: Saved | null): LineItem[] {
  const { lines } = fields.form;
  return lines.map((line, at) => {
    const savedLine = saved?.lines[at];
    // An item with no words yet is named by its place.
    const name = line.text.trim() || t("priced.itemNumber", { number: at + 1 });
    const cell = (part: keyof PricedFormLine, label: string) => (
      <LineField fields={fields} at={at} part={part} label={label} />
    );
    return {
      // Items have no id before the save; every field is controlled, so the place will do.
      id: String(at),
      item: cell("text", t("priced.itemNumber", { number: at + 1 })),
      quantity: cell("quantity", t("priced.quantityOf", { item: name })),
      price: cell("price", t("priced.priceOf", { item: name })),
      total: savedLine?.totalCents == null ? t("priced.noAmount") : centsText(savedLine.totalCents),
      remove: {
        label: t("priced.remove", { item: name }),
        onRemove: () => {
          const kept = lines.filter((_, one) => one !== at);
          fields.onLines(kept.length > 0 ? kept : [EMPTY_PRICED_LINE], Math.max(at - 1, 0));
        },
      },
    };
  });
}

function LineField({
  fields: { form, problems, onField },
  at,
  part,
  label,
}: {
  fields: PricedFields;
  at: number;
  part: keyof PricedFormLine;
  label: string;
}) {
  const field: PricedFormField = `lines.${at}.${part}`;
  const problem = problems[field];
  const onType = (typed: string) =>
    onField(field, {
      lines: form.lines.map((line, one) => (one === at ? { ...line, [part]: typed } : line)),
    });
  return (
    <Input
      name={part}
      data-field={field}
      label={label}
      hideLabel
      autoComplete="off"
      value={form.lines[at]?.[part] ?? ""}
      onChange={(event) => onType(event.target.value)}
      error={problem && pricedProblemText(field, problem)}
      {...(part === "text"
        ? { maxLength: estimateLimits.lineTextMaxChars }
        : {
            align: "end",
            inputMode: part === "price" ? "decimal" : "numeric",
            placeholder: part === "quantity" ? "1" : undefined,
          })}
    />
  );
}

function AddItem({
  fields: { form, onLines },
  label = t("priced.addItem"),
}: {
  fields: PricedFields;
  label?: string;
}) {
  const { lines } = form;
  return (
    <Button
      variant="tertiary"
      size="sm"
      icon="plus"
      disabled={lines.length >= estimateLimits.maxLines}
      onClick={() => onLines([...lines, EMPTY_PRICED_LINE], lines.length)}
    >
      {label}
    </Button>
  );
}

export function TaxAndNote({ fields: { form, problems, onField } }: { fields: PricedFields }) {
  const error = (field: "taxPercent" | "note") =>
    problems[field] && pricedProblemText(field, problems[field]);
  return (
    <>
      <Input
        name="taxPercent"
        data-field="taxPercent"
        label={t("priced.tax")}
        inputMode="decimal"
        autoComplete="off"
        placeholder={t("priced.noTax")}
        value={form.taxPercent}
        onChange={(event) => onField("taxPercent", { taxPercent: event.target.value })}
        error={error("taxPercent")}
      />
      <Textarea
        name="note"
        data-field="note"
        label={t("priced.note")}
        value={form.note}
        onChange={(event) => onField("note", { note: event.target.value })}
        error={error("note")}
      />
    </>
  );
}
