// Which row of Settings, Business is open (B474): one at a time, and typed text is never dropped by
// another Edit. `/settings?edit=share` opens one at once (B472).
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

const ROW_KEYS = [
  "name",
  "phone",
  "address",
  "google",
  "share",
  "settleUp",
  "taxRate",
  "taxShare",
  "timeZone",
] as const;
export type RowKey = (typeof ROW_KEYS)[number];

/** What the form of the open row needs. */
export type OpenRow = {
  formId: string;
  /** Another Edit was pressed while this row has changes. */
  isHeld: boolean;
  markChanged: (isChanged: boolean) => void;
  close: () => void;
};

export type Rows = OpenRow & {
  open: RowKey | null;
  edit: (key: RowKey) => void;
  editButtonId: (key: RowKey) => string;
};

export const focusFirstField = (formId: string) =>
  document
    .getElementById(formId)
    ?.querySelector<HTMLElement>('input:not([type="radio"]), select')
    ?.focus();

/** `wanted`: the row the address names. An unknown name opens none. */
export function useOpenRow(wanted: unknown): Rows {
  const id = useId();
  const formId = `${id}-form`;
  const [open, setOpen] = useState(() => ROW_KEYS.find((key) => key === wanted) ?? null);
  const [isHeld, setHeld] = useState(false);
  const hasChanges = useRef(false);
  const last = useRef<RowKey | null>(null);

  // Focus goes back to the Edit of the row that closed. `RowForm` takes it in.
  useEffect(() => {
    if (!open && last.current) document.getElementById(`${id}-${last.current}`)?.focus();
    last.current = open;
  }, [open, id]);

  const show = useCallback((key: RowKey | null) => {
    hasChanges.current = false;
    setHeld(false);
    setOpen(key);
  }, []);
  const markChanged = useCallback((isChanged: boolean) => {
    hasChanges.current = isChanged;
    // Back to the saved value: nothing left to save or cancel.
    if (!isChanged) setHeld(false);
  }, []);

  return useMemo(
    () => ({
      open,
      formId,
      isHeld,
      markChanged,
      close: () => show(null),
      edit: (key) => {
        if (!hasChanges.current) return show(key);
        setHeld(true);
        focusFirstField(formId);
      },
      editButtonId: (key) => `${id}-${key}`,
    }),
    [open, id, formId, isHeld, markChanged, show],
  );
}
