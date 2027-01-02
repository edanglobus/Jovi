// Web FloatPanel (design/v4/servlex-look/new-job-and-who-goes, 4): a small gray sheet over the form, under what was
// pressed. Nothing moves, and what is filled in there is kept as it is typed: a press outside or Escape closes it.
import { Popover } from "@base-ui/react/popover";
import type { ReactNode, RefObject } from "react";
import { cn } from "./cn";
import { CenteredDrawer } from "./drawer-look";
import { FLOAT_SHADOW } from "./layer";

export type FloatPanelProps = {
  /** Names it; with `hasTitle` it is over what is in it. */
  label: string;
  hasTitle?: boolean;
  isOpen: boolean;
  onClose: () => void;
  /** What it lies under, and is as wide as. A press there is that thing's own. */
  anchor: RefObject<HTMLElement | null>;
  children: ReactNode;
};

/** Where the focus goes: the picked day or pill, else the first field. */
const PICKED = '[data-day][tabindex="0"], [role="radio"][aria-checked="true"]';
const FIRST = 'input:not([aria-hidden]), select, textarea, button, [role="radio"]';

export function FloatPanel({
  label,
  hasTitle = false,
  isOpen,
  onClose,
  anchor,
  children,
}: FloatPanelProps) {
  return (
    <Popover.Root
      open={isOpen}
      onOpenChange={(next, details) => {
        if (next) return;
        const isOwn =
          details.reason === "outside-press" &&
          anchor.current?.contains(details.event.target as Node | null);
        if (isOwn) details.cancel();
        else onClose();
      }}
    >
      <Popover.Portal>
        <Popover.Positioner
          anchor={anchor}
          sideOffset={6}
          collisionPadding={12}
          align="start"
          className="z-50 outline-none"
        >
          <Popover.Popup
            aria-label={label}
            initialFocus={(): HTMLElement | boolean => {
              const popup = document.querySelector<HTMLElement>("[data-float]");
              return (
                popup?.querySelector<HTMLElement>(PICKED) ??
                popup?.querySelector<HTMLElement>(FIRST) ??
                true
              );
            }}
            data-float=""
            className={cn(
              "m-0 box-border flex max-h-(--available-height) w-(--anchor-width) min-w-[300px] flex-col gap-3 overflow-y-auto rounded-sheet border border-solid border-border-default bg-bg-page p-3 font-sans outline-none",
              "origin-[var(--transform-origin)] transition-[opacity,scale] duration-150 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none",
              FLOAT_SHADOW,
            )}
          >
            {hasTitle ? (
              <h3 className="m-0 px-1 text-body font-[600] text-text-primary">{label}</h3>
            ) : null}
            <CenteredDrawer value={true}>{children}</CenteredDrawer>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
