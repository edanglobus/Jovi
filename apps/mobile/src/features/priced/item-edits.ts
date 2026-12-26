// The presses and typing on the items of an open form (B485), for a flow that keeps the form.
import { EMPTY_PRICED_LINE, type PricedFormField, type PricedFormLine } from "@jovi/shared";

export function itemEdits(form: {
  linesNow: () => PricedFormLine[];
  /** One field was typed in. */
  onType: (field: PricedFormField, lines: PricedFormLine[]) => void;
  /** An item came or went: the numbers of the others moved. */
  onLines: (lines: PricedFormLine[], openItem: number | null) => void;
}) {
  return {
    typeItem(at: number, part: keyof PricedFormLine, typed: string) {
      const lines = form
        .linesNow()
        .map((line, one) => (one === at ? { ...line, [part]: typed } : line));
      form.onType(`lines.${at}.${part}`, lines);
    },
    addItem() {
      const lines = form.linesNow();
      form.onLines([...lines, EMPTY_PRICED_LINE], lines.length);
    },
    removeItem(at: number) {
      const kept = form.linesNow().filter((_, one) => one !== at);
      if (kept.length > 0) form.onLines(kept, null);
      else form.onLines([EMPTY_PRICED_LINE], 0);
    },
  };
}
