// From one sheet to the next (B220, B505).

/**
 * iOS can't show a Modal while another is closing and may drop it: hold the item until the first
 * Modal's onDismiss. Android has no onDismiss and opens the second Modal fine, so open it now.
 */
export function sheetHandoff<T>(os: string) {
  let waiting: T | null = null;
  return {
    hand(item: T, open: (item: T) => void) {
      if (os === "ios") waiting = item;
      else open(item);
    },
    dismissed(open: (item: T) => void) {
      const item = waiting;
      waiting = null;
      if (item !== null) open(item);
    },
  };
}
