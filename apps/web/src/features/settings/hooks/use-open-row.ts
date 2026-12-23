// Which row of Settings, Business is open (B474): one at a time, and typed text is never dropped by
// another Edit.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

export type RowKey = "name" | "phone" | "address" | "google" | "share" | "settleUp" | "timeZone";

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

const focusFirstField = (formId: string) =>
  document
    .getElementById(formId)
    ?.querySelector<HTMLElement>('input:not([type="radio"]), select')
    ?.focus();

export function useOpenRow(): Rows {
  const id = useId();
  const formId = `${id}-form`;
  const [open, setOpen] = useState<RowKey | null>(null);
  const [isHeld, setHeld] = useState(false);
  const hasChanges = useRef(false);
  const last = useRef<RowKey | null>(null);

  // Focus follows: into the row that opens, back to the Edit of the one that closed.
  useEffect(() => {
    if (open) focusFirstField(formId);
    else if (last.current) document.getElementById(`${id}-${last.current}`)?.focus();
    last.current = open;
  }, [open, id, formId]);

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
