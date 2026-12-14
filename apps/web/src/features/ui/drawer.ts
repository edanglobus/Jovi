// Key handling of the Drawer, plain so it is tested without a browser.

/** Escape closes the drawer; other keys do nothing. */
export function drawerKeyDown(event: { key: string }, onClose: () => void): void {
  if (event.key === "Escape") onClose();
}
