// Web FieldCard (B956, design/v4/servlex-look, pictures 18 and 34): several fields in one white card. Inside it an
// Input, Textarea or Select is a row: its name small on top, no box of its own, a line between two.
import { createContext, type ReactNode, useContext } from "react";

/** What is drawn around a field: its own box with its name over it, the card it is a row of, or a row of New job's
 * groups: with its name in gray in the empty field (`line`), or its name at the start and the value at the end (`side`). */
const Around = createContext<"own" | "card" | "line" | "side">("own");

/** Around one field of the card, its line under it too. */
const FIELD_ROW =
  "gap-0 px-4 py-2.5 focus-within:shadow-[inset_0_0_0_2px_var(--color-border-brand)] has-aria-invalid:shadow-[inset_0_0_0_1px_var(--color-status-danger)]";
const ROW_LABEL = "text-caption font-[400] text-text-secondary";
const LOOKS = {
  own: { around: "", label: "text-label text-text-primary", corner: "end-0 top-0", under: "" },
  card: { around: FIELD_ROW, label: ROW_LABEL, corner: "end-4 top-2.5", under: "px-4 pb-2.5" },
  line: {
    around: "gap-0 py-2.5 ps-12 pe-4",
    label: "sr-only",
    corner: "end-4 top-2.5",
    under: "ps-12 pe-4 pb-2",
  },
  side: {
    around:
      "flex-row flex-wrap items-center gap-x-4 gap-y-0 px-4 py-2.5 [&>div]:min-w-24 [&>div]:flex-1 [&>textarea]:min-w-24 [&>textarea]:flex-1 [&_input]:text-end [&_textarea]:text-end [&_select]:text-end [&>p]:basis-full [&>p]:text-end has-aria-invalid:shadow-[inset_0_0_0_1px_var(--color-status-danger)]",
    label: "shrink-0 text-body-small text-text-secondary",
    corner: "end-4 top-2.5",
    under: "px-4 pb-2.5",
  },
};
/** The classes around a field, of its name, of what stands across from the name, and of a line put under it. */
export function useFieldLook() {
  const around = useContext(Around);
  return { ...LOOKS[around], isRow: around !== "own" };
}
/** In place of the box: what has the focus is the whole row. */
export const ROW_INPUT =
  "m-0 box-border w-full border-0 bg-transparent p-0 font-sans text-body-small text-text-primary outline-none placeholder:text-text-quaternary disabled:opacity-50";

export function FieldCard({ children }: { children: ReactNode }) {
  return (
    <Around value="card">
      <div className="overflow-hidden rounded-sheet bg-bg-surface font-sans dark:border dark:border-solid dark:border-border-default [&>*]:border-0 [&>*]:border-solid [&>*]:border-border-default [&>*:not(:first-child)]:border-t">
        {children}
      </div>
    </Around>
  );
}

/** Around the field of an `IconField`. Not in the door. */
export const LineFields = ({ children }: { children: ReactNode }) => (
  <Around value="line">{children}</Around>
);
/** Around the fields of a `SideGroup`. Not in the door. */
export const SideFields = ({ children }: { children: ReactNode }) => (
  <Around value="side">{children}</Around>
);
