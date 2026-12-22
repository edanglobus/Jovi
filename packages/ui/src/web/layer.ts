// Classes the floating composites share (Dialog, Drawer, Menu, Toast). No shadow token yet:
// the shadow mixes the ink token, so it follows a theme change.

/** Soft two-step shadow in ink: a wide blur plus a close one. */
export const FLOAT_SHADOW =
  "shadow-[0_12px_32px_-8px_color-mix(in_oklab,var(--color-text-primary)_20%,transparent),0_2px_6px_color-mix(in_oklab,var(--color-text-primary)_8%,transparent)]";

/** The page behind a dialog or drawer: ink at 40%, fades in. */
export const SCRIM =
  "fixed inset-0 z-40 bg-text-primary/40 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none";

/** A 32 px round icon button (close, row menu); the hit target stays at least 24 px. */
export const ICON_BUTTON =
  "m-0 box-border inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-fg-icon outline-none hover:bg-bg-selected hover:text-text-primary focus-visible:ring-4 focus-visible:ring-focus-ring data-popup-open:bg-bg-selected";
