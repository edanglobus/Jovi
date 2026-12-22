// Web NavSheet: the Sidebar over the page on a phone (B415). A Base UI Dialog at the inline
// start, like Drawer at the end: focus trap, Escape, a press on the scrim, focus back.
import { Dialog as Base } from "@base-ui/react/dialog";
import type { ReactElement, ReactNode } from "react";
import { cn } from "./cn";
import { FLOAT_SHADOW, SCRIM } from "./layer";

export type NavSheetProps = {
  /** Names the dialog for screen readers. */
  label: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The button that opens it (focus comes back to it on close). */
  trigger: ReactElement;
  /** The open Sidebar, with its own close button. */
  children: ReactNode;
};

export function NavSheet({
  label,
  open,
  defaultOpen,
  onOpenChange,
  trigger,
  children,
}: NavSheetProps) {
  return (
    <Base.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}
    >
      <Base.Trigger render={trigger} />
      <Base.Portal>
        <Base.Backdrop className={SCRIM} />
        <Base.Popup
          aria-label={label}
          aria-modal="true"
          className={cn(
            "fixed inset-y-0 start-0 z-50 m-0 box-border flex max-w-full bg-bg-surface font-sans outline-none",
            "transition-transform duration-[250ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-starting-style:-translate-x-full data-ending-style:-translate-x-full rtl:data-starting-style:translate-x-full rtl:data-ending-style:translate-x-full motion-reduce:transition-none",
            FLOAT_SHADOW,
          )}
        >
          {children}
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}
