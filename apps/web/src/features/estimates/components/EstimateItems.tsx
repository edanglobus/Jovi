import {
  EMPTY_ESTIMATE_LINE,
  type EstimateFormField,
  type EstimateFormLine,
  estimateLimits,
} from "@jovi/shared";
import { Button, Input, type LineItem, LineItems } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { moneyText, problemText, totalsText } from "../estimates";
import type { EstimateEditor } from "../hooks/use-estimate-editor";

/** The items and the API's totals: fields for a draft, else plain text. */
export function EstimateItems({ editor }: { editor: EstimateEditor }) {
  const { isEditing, shown, amountsStale } = editor;
  return (
    <LineItems
      label={t("estimates.items")}
      labels={{
        item: t("estimates.item"),
        quantity: t("estimates.quantityShort"),
        price: t("estimates.price"),
        total: t("estimates.total"),
      }}
      rows={isEditing ? formRows(editor) : savedRows(editor)}
      add={isEditing ? <AddItem editor={editor} /> : undefined}
      totals={totalsText(amountsStale ? null : shown)}
      {...(amountsStale && { note: t("estimates.saveForTotal") })}
    />
  );
}

const savedRows = ({ shown }: EstimateEditor): LineItem[] =>
  (shown?.lines ?? []).map((line, at) => ({
    id: String(at),
    item: line.text,
    quantity: String(line.quantity),
    price: moneyText(line.unitCents),
    total: moneyText(line.totalCents),
  }));

function formRows(editor: EstimateEditor): LineItem[] {
  const { form, shown, amountsStale } = editor;
  return form.lines.map((line, at) => {
    const saved = amountsStale ? undefined : shown?.lines[at];
    // An item with no words yet is named by its place.
    const name = line.text.trim() || t("estimates.itemNumber", { number: at + 1 });
    const cell = (part: keyof EstimateFormLine, label: string) => (
      <LineField editor={editor} at={at} part={part} label={label} />
    );
    return {
      // Items have no id before the save; every field is controlled, so the place will do.
      id: String(at),
      item: cell("text", t("estimates.itemNumber", { number: at + 1 })),
      quantity: cell("quantity", t("estimates.quantityOf", { item: name })),
      price: cell("price", t("estimates.priceOf", { item: name })),
      total: saved ? moneyText(saved.totalCents) : t("estimates.noAmount"),
      remove: {
        label: t("estimates.remove", { item: name }),
        onRemove: () => {
          const left = form.lines.filter((_, one) => one !== at);
          editor.onLines(left.length > 0 ? left : [EMPTY_ESTIMATE_LINE], Math.max(at - 1, 0));
        },
      },
    };
  });
}

function LineField({
  editor,
  at,
  part,
  label,
}: {
  editor: EstimateEditor;
  at: number;
  part: keyof EstimateFormLine;
  label: string;
}) {
  const { form, problems } = editor;
  const field: EstimateFormField = `lines.${at}.${part}`;
  const problem = problems[field];
  const onType = (typed: string) =>
    editor.onField(field, {
      ...form,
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
      error={problem && problemText(field, problem)}
      {...(part === "text"
        ? { maxLength: estimateLimits.lineTextMaxChars }
        : { align: "end", inputMode: part === "price" ? "decimal" : "numeric" })}
    />
  );
}

function AddItem({ editor }: { editor: EstimateEditor }) {
  const { lines } = editor.form;
  return (
    <Button
      variant="tertiary"
      size="sm"
      icon="plus"
      disabled={lines.length >= estimateLimits.maxLines}
      onClick={() => editor.onLines([...lines, EMPTY_ESTIMATE_LINE], lines.length)}
    >
      {t("estimates.addItem")}
    </Button>
  );
}
