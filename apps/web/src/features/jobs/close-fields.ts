// What each field, and each part, of Close the job does to what is typed (B321).
import {
  addPart,
  changeCount,
  type MoneyParty,
  oneLine,
  pickPaidTo,
  removePart,
} from "@jovi/shared";
import {
  type CloseDraft,
  customerPriceCents,
  EMPTY_PART,
  type PayAnswer,
  partPriceCents,
  payWith,
  type TypedPart,
} from "./close";

export type Change = (next: (now: CloseDraft) => CloseDraft) => void;

export const fieldsOf = (change: Change) => ({
  onAmount: (amount: string) => change((now) => ({ ...now, amount, amountTyped: true })),
  onFee: (fee: string) => change((now) => ({ ...now, fee })),
  onTax: (tax: string) => change((now) => ({ ...now, tax, taxTyped: true })),
  onNextTime: (nextTime: string) => change((now) => ({ ...now, nextTime })),
  onHow: (how: PayAnswer) => change((now) => payWith(now, how)),
  onPaidTo: (paidTo: MoneyParty) => change((now) => pickPaidTo(now, paidTo)),
  onPartsOpen: () => change((now) => ({ ...now, partsOpen: !now.partsOpen })),
  onPart: (part: Partial<TypedPart> | null) =>
    change((now) => ({
      ...now,
      // What was missing shows again on the next Add.
      part: part && { ...EMPTY_PART, ...now.part, ...part, tried: false },
    })),
  onAddPart: () =>
    change((now) => {
      if (now.part === null) return now;
      const { name, paidBy } = now.part;
      const eachCents = partPriceCents(now.part) ?? 0;
      const customerEachCents = customerPriceCents(now.part);
      const parts =
        customerEachCents === null
          ? now.parts
          : addPart(now.parts, {
              name: oneLine(name),
              eachCents,
              customerEachCents,
              count: 1,
              paidBy,
            });
      return parts === now.parts
        ? { ...now, part: { ...now.part, tried: true } }
        : { ...now, parts, part: null };
    }),
  onCount: (index: number, by: number) =>
    change((now) => ({ ...now, parts: changeCount(now.parts, index, by) })),
  onRemovePart: (index: number) =>
    change((now) => ({ ...now, parts: removePart(now.parts, index) })),
});
