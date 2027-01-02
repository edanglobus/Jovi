// Web FieldCard (B956, design/v4/servlex-look, pictures 18 and 34): several fields in one white card. Inside it an
// Input, Textarea or Select is a row: its name small on top, no box of its own, a line between two.
import { createContext, type ReactNode, useContext } from "react";
import type { IconName } from "../icons/names";
import { Icon } from "./Icon";

/** What is drawn around a field: its own box with its name over it, the card it is a row of, or a `FieldBox`. */
const Around = createContext<"own" | "card" | "box">("own");

/** Around one field of the card, its line under it too. */
const FIELD_ROW =
  "gap-0 px-4 py-2.5 focus-within:shadow-[inset_0_0_0_2px_var(--color-border-brand)] has-aria-invalid:shadow-[inset_0_0_0_1px_var(--color-status-danger)]";
const ROW_LABEL = "text-caption font-[400] text-text-secondary";
const LOOKS = {
  own: { around: "", label: "text-label text-text-primary", corner: "end-0 top-0", under: "" },
  card: { around: FIELD_ROW, label: ROW_LABEL, corner: "end-4 top-2.5", under: "px-4 pb-2.5" },
  box: {
    around: "gap-0 py-2 ps-11 pe-3.5",
    label: ROW_LABEL,
    corner: "end-3.5 top-2",
    under: "ps-11 pe-3.5 pb-2",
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

/** One field as a box of its own, with its icon and name inside (B1000, picture 69). A check once it is filled in. */
export function FieldBox({
  icon,
  isDone = false,
  children,
}: {
  icon: IconName;
  isDone?: boolean;
  children: ReactNode;
}) {
  return (
    <Around value="box">
      <div className="group relative rounded-sheet border border-solid border-border-default bg-bg-surface font-sans focus-within:border-border-brand focus-within:ring-4 focus-within:ring-focus-ring has-aria-invalid:border-status-danger">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute start-3.5 top-4 flex text-fg-icon group-focus-within:text-fg-brand"
        >
          <Icon name={icon} size={18} />
        </span>
        {children}
        {isDone ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute end-3.5 top-4 flex text-status-success group-focus-within:hidden group-has-aria-invalid:hidden"
          >
            <Icon name="check" size={18} />
          </span>
        ) : null}
      </div>
    </Around>
  );
}
