// Shadow, layer and motion classes the web door shares. No shadow token yet: the shadows mix
// the ink token, which is white in Dark: there a veil is the page color and a shadow is off (B672).

/** Soft two-step shadow in ink: a wide blur plus a close one. */
export const FLOAT_SHADOW =
  "shadow-[0_12px_32px_-8px_color-mix(in_oklab,var(--color-text-primary)_20%,transparent),0_2px_6px_color-mix(in_oklab,var(--color-text-primary)_8%,transparent)] dark:shadow-none";

/** Close shadow under a Primary button: ink at 8%. */
export const RAISED_SHADOW =
  "shadow-[0_1px_2px_color-mix(in_oklab,var(--color-text-primary)_8%,transparent)] dark:shadow-none";

/** Fainter one under a Secondary button: ink at 5%. */
export const LINE_SHADOW =
  "shadow-[0_1px_2px_color-mix(in_oklab,var(--color-text-primary)_5%,transparent)] dark:shadow-none";

/** Press: scale springs a little past its end (1.3) in 350 ms, the fill fades in 150 ms. */
export const PRESS_SPRING =
  "[transition:background-color_150ms_ease-out,scale_350ms_cubic-bezier(0.22,1.3,0.36,1)]";

/** The page behind a dialog or drawer: ink at 40% (Dark: the page color at 70%), fades in. */
export const SCRIM =
  "fixed inset-0 z-40 bg-text-primary/40 dark:bg-bg-page/70 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none";

/** A 32 px round icon button (close, row menu); the hit target stays at least 24 px. */
export const ICON_BUTTON =
  "m-0 box-border inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-fg-icon outline-none hover:bg-bg-selected hover:text-text-primary focus-visible:ring-4 focus-visible:ring-focus-ring data-popup-open:bg-bg-selected";

/**
 * A card in the new look: a gray group with no line around it (`flat:` in styles.css), white in a phone's window.
 * A gray button on a gray page would not be seen, so there it is white and only in a card gray (`--pill-fill`).
 */
export const FLAT =
  "flat:border-transparent flat:bg-bg-hover flat:shadow-none flat:phone:bg-bg-card flat:[--pill-fill:var(--color-bg-selected)]";

/** A table in the new look: its lines lie on the page. */
export const FLAT_PAGE = "flat:border-transparent flat:bg-transparent flat:shadow-none";

/** A row that lights up under the mouse, also in a gray group. */
export const ROW_HOVER = "hover:bg-bg-hover flat:hover:bg-bg-selected";
