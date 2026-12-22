// Web Drawer: a Base UI Dialog as a full-height panel at the inline end (Base UI: "a panel that
// slides in and needs no swipe is a positioned Dialog"). Focus trap, Escape, focus back.
import { Dialog as Base } from "@base-ui/react/dialog";
import type { ReactElement, ReactNode } from "react";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLOAT_SHADOW, ICON_BUTTON, SCRIM } from "./layer";

export type DrawerProps = {
  title: string;
  /** A short line above the title (the job's status). */
  eyebrow?: ReactNode;
  /** Names the X button. */
  closeLabel: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The button that opens it (focus comes back to it on close). */
  trigger?: ReactElement;
  children?: ReactNode;
  /** The action bar at the bottom. */
  footer?: ReactNode;
  className?: string;
};

export function Drawer({
  title,
  eyebrow,
  closeLabel,
  open,
  defaultOpen,
  onOpenChange,
  trigger,
  children,
  footer,
  className,
}: DrawerProps) {
  return (
    <Base.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}
    >
      {trigger ? <Base.Trigger render={trigger} /> : null}
      <Base.Portal>
        <Base.Backdrop className={SCRIM} />
        <Base.Popup
          aria-modal="true"
          className={cn(
            "fixed inset-y-0 end-0 z-50 m-0 box-border flex w-[440px] max-w-full flex-col border-s border-border-default bg-bg-surface font-sans text-text-primary outline-none",
            "transition-transform duration-[350ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-starting-style:translate-x-full data-ending-style:translate-x-full rtl:data-starting-style:-translate-x-full rtl:data-ending-style:-translate-x-full motion-reduce:transition-none",
            FLOAT_SHADOW,
            className,
          )}
        >
          <div className="flex items-start gap-3 border-b border-border-default px-6 py-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {eyebrow ? <div className="text-caption text-text-secondary">{eyebrow}</div> : null}
              <Base.Title className="m-0 text-title text-text-primary">{title}</Base.Title>
            </div>
            <Base.Close aria-label={closeLabel} className={ICON_BUTTON}>
              <Icon name="x" />
            </Base.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-4 text-body-small">{children}</div>
          {footer ? (
            <div className="flex justify-end gap-2 border-t border-border-default px-6 py-4">
              {footer}
            </div>
          ) : null}
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}
