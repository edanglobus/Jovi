// An amount that a press turns into the same money said another way, and back (B1004): with the tax or without it.

/** What it turns into. `see` and `back` say what the press does. */
export interface OtherAmount {
  label: string;
  value: string;
  see: string;
  back: string;
  /** In place of the line under it. */
  line?: string | null;
}

export interface TurnedAmount {
  label: string;
  value: string;
  line?: string | null | undefined;
}

/** What shows now. `spoken`: the amount and what the press does; null with nothing to turn to. */
export function turnedAmount(
  amount: TurnedAmount & { other?: OtherAmount | undefined },
  isOther: boolean,
): TurnedAmount & { spoken: string | null } {
  const { other, ...own } = amount;
  if (!other) return { ...own, spoken: null };
  const { see, back, ...turned } = other;
  const shown = isOther ? { ...own, ...turned } : own;
  return { ...shown, spoken: `${shown.label}, ${shown.value}. ${isOther ? back : see}` };
}
