// Key handling of the old Dialog and the photo, plain so it is tested without a browser.

type Focusable = { focus: () => void };
export type DrawerKey = {
  key: string;
  shiftKey?: boolean;
  /** The focused element when the key went down. */
  target?: unknown;
  preventDefault?: () => void;
};

/** Buttons, links and fields a person can Tab to inside the drawer. */
export const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The control Tab should move to so focus stays inside the modal drawer: last wraps to first,
 * Shift+Tab on the first (or on the panel itself) wraps to last. Undefined lets the browser move.
 */
export function tabTarget<T>(event: DrawerKey, controls: readonly T[]): T | undefined {
  if (event.key !== "Tab" || controls.length === 0) return undefined;
  const at = controls.indexOf(event.target as T);
  const wrap = event.shiftKey ? at <= 0 : at === -1 || at === controls.length - 1;
  if (!wrap) return undefined;
  event.preventDefault?.();
  return event.shiftKey ? controls[controls.length - 1] : controls[0];
}

/** Escape closes the drawer; Tab stays inside it; other keys do nothing. */
export function drawerKeyDown(
  event: DrawerKey,
  onClose: () => void,
  controls: () => readonly Focusable[] = () => [],
): void {
  if (event.key === "Escape") onClose();
  if (event.key === "Tab") tabTarget(event, controls())?.focus();
}
