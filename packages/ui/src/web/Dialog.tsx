// Web Dialog (Base UI): a centered card over the page. Base UI traps focus, closes on Escape and
// gives focus back to the trigger. `alertdialog` asks for a check and ignores outside clicks.
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog as Base } from "@base-ui/react/dialog";
import type { ReactElement, ReactNode } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLOAT_SHADOW, SCRIM } from "./layer";

/** The new look (design/v4/servlex-look 36): a gray card with white groups, also an app's own soft boxes. */
const GRAY =
  "look:bg-bg-hover look:[--color-background:var(--color-bg-surface)] look:[--color-soft:var(--color-bg-surface)]";

export type DialogProps = {
  title: string;
  description?: string;
  /** Shown above the title in a round tile. */
  icon?: IconName;
  /** `danger`: a red tile, for something that can't be undone. */
  iconTone?: "neutral" | "danger";
  /** `dialog` for a form, `alertdialog` for a check ("Cancel this job?"). */
  role?: "dialog" | "alertdialog";
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The button that opens it (focus comes back to it on close). */
  trigger?: ReactElement;
  /** Where the focus goes on closing when what opened it goes away; back to that by default. */
  returnTo?: () => HTMLElement | null;
  children?: ReactNode;
  /** The buttons, at the end of the card. */
  footer?: ReactNode;
  className?: string;
};

export function Dialog({
  title,
  description,
  icon,
  iconTone = "neutral",
  role = "dialog",
  open,
  defaultOpen,
  onOpenChange,
  trigger,
  returnTo,
  children,
  footer,
  className,
}: DialogProps) {
  const Parts = role === "alertdialog" ? AlertDialog : Base;
  return (
    <Parts.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}
    >
      {trigger ? <Parts.Trigger render={trigger} /> : null}
      <Parts.Portal>
        {/* Asked from a drawer: Base UI draws no scrim of its own there, and the drawer is as white. */}
        <Parts.Backdrop forceRender className={cn(SCRIM, "z-50")} />
        <Parts.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <Parts.Popup
            aria-modal="true"
            data-dialog=""
            finalFocus={() => returnTo?.() ?? true}
            className={cn(
              "m-0 box-border flex max-h-full w-full max-w-[440px] flex-col gap-4 overflow-y-auto rounded-sheet bg-bg-surface p-6 font-sans text-text-primary outline-none",
              "transition-[opacity,scale] duration-200 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0 motion-reduce:transition-none",
              FLOAT_SHADOW,
              GRAY,
              className,
            )}
          >
            {icon ? (
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-full",
                  iconTone === "danger"
                    ? "bg-status-danger-bg text-status-danger"
                    : "bg-bg-selected text-text-primary",
                )}
              >
                <Icon name={icon} />
              </span>
            ) : null}
            <div className="flex flex-col gap-1">
              <Parts.Title className="m-0 text-title text-text-primary">{title}</Parts.Title>
              {description ? (
                <Parts.Description className="m-0 text-body-small text-text-secondary">
                  {description}
                </Parts.Description>
              ) : null}
            </div>
            {children}
            {footer ? (
              <div className="flex flex-wrap justify-end gap-2 look:*:h-10 look:*:not-only:flex-1">
                {footer}
              </div>
            ) : null}
          </Parts.Popup>
        </Parts.Viewport>
      </Parts.Portal>
    </Parts.Root>
  );
}
