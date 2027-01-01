// Web FieldCard (B956, design/v4/servlex-look, pictures 18 and 34): several fields in one white card. Inside it an
// Input, Textarea or Select is a row: its name small on top, no box of its own, a line between two.
import { createContext, type ReactNode, useContext } from "react";

const InCard = createContext(false);
/** The field is a row of a card. */
export const useIsRow = () => useContext(InCard);

/** Around one field of the card, its line under it too. */
const FIELD_ROW =
  "gap-0 px-4 py-2.5 focus-within:shadow-[inset_0_0_0_2px_var(--color-border-brand)] has-aria-invalid:shadow-[inset_0_0_0_1px_var(--color-status-danger)]";
const ROW_LABEL = "text-caption font-[400] text-text-secondary";
/** The classes around a field and of its name. */
export const fieldLook = (isRow: boolean) => ({
  around: isRow ? FIELD_ROW : "",
  label: isRow ? ROW_LABEL : "text-label text-text-primary",
  /** Of what stands across from the name. */
  corner: isRow ? "end-4 top-2.5" : "end-0 top-0",
});
/** In place of the box: what has the focus is the whole row. */
export const ROW_INPUT =
  "m-0 box-border w-full border-0 bg-transparent p-0 font-sans text-body-small text-text-primary outline-none placeholder:text-text-quaternary disabled:opacity-50";

export function FieldCard({ children }: { children: ReactNode }) {
  return (
    <InCard value={true}>
      <div className="overflow-hidden rounded-sheet bg-bg-surface font-sans dark:border dark:border-solid dark:border-border-default [&>*]:border-0 [&>*]:border-solid [&>*]:border-border-default [&>*:not(:first-child)]:border-t">
        {children}
      </div>
    </InCard>
  );
}
