// Web filters under their button (B945, design/v4/servlex-look): lists side by side over the page, which changes
// behind it at every press. In a phone's window the same lists are in a Drawer.
import { Popover } from "@base-ui/react/popover";
import { type ReactNode, type RefObject, useEffect, useRef } from "react";
import { cn } from "./cn";
import { Drawer } from "./Drawer";
import { Icon } from "./Icon";
import { FLOAT_SHADOW } from "./layer";
import { useMedia } from "./use-media";

export type FilterChoice = { id: string; label: string; isOn: boolean; onPress: () => void };

/** One list: a round dot picks one, a square with a check picks several. */
export function FilterList({
  title,
  isMany = false,
  choices,
}: {
  title: string;
  isMany?: boolean;
  choices: readonly FilterChoice[];
}) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-0.5 border-0 p-0">
      <legend className="mb-1 px-2 font-sans text-label font-[600] text-text-primary">
        {title}
      </legend>
      {choices.map(({ id, label, isOn, onPress }) => (
        <button
          key={id}
          type="button"
          aria-pressed={isOn}
          onClick={onPress}
          className={cn(
            "m-0 flex min-h-8 w-full cursor-pointer items-center gap-2.5 rounded-control border-0 px-2 text-start font-sans text-body-small outline-none focus-visible:ring-4 focus-visible:ring-focus-ring max-[600px]:min-h-11",
            isOn
              ? "bg-bg-brand-selected font-[500] text-text-link"
              : "bg-transparent text-text-primary hover:bg-bg-selected",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "box-border flex size-4 shrink-0 items-center justify-center border border-solid text-text-on-action",
              isMany ? "rounded-[4px]" : "rounded-full",
              isOn ? "border-fg-brand bg-fg-brand" : "border-border-strong bg-bg-surface",
            )}
          >
            {isOn && isMany ? <Icon name="check" size={12} /> : null}
            {isOn && !isMany ? <span className="size-1.5 rounded-full bg-current" /> : null}
          </span>
          <span className="min-w-0 truncate">{label}</span>
        </button>
      ))}
    </fieldset>
  );
}

/** Comes at the end of what scrolls, so it shows itself. */
function Days({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.scrollIntoView({ block: "nearest" }), []);
  return (
    <div ref={box} className="mt-4 border-0 border-t border-solid border-border-default pt-4 pb-1">
      {children}
    </div>
  );
}

export function FilterFloat({
  open,
  onClose,
  anchor,
  title,
  closeLabel,
  footer,
  days,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** The button it opens from. */
  anchor: RefObject<HTMLButtonElement | null>;
  /** Read aloud; seen only in the Drawer. */
  title: string;
  closeLabel: string;
  footer: ReactNode;
  /** The calendar under the lists, while days are picked. */
  days?: ReactNode;
  /** The `FilterList`s. */
  children: ReactNode;
}) {
  const isPhone = useMedia("(max-width: 600px)");
  const popup = useRef<HTMLDivElement>(null);
  const body = (
    <>
      <div className="grid grid-cols-4 gap-x-4 gap-y-5 max-[900px]:grid-cols-2">{children}</div>
      {days ? <Days>{days}</Days> : null}
    </>
  );
  if (isPhone) {
    return (
      <Drawer
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        subject="filters"
        {...{ title, closeLabel, footer }}
      >
        <div>{body}</div>
      </Drawer>
    );
  }
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next, { event }) => {
        // Its own button closes it by itself: here too, one press would close and open it.
        if (!next && !anchor.current?.contains(event.target as Node)) onClose();
      }}
    >
      <Popover.Portal>
        <Popover.Positioner
          anchor={anchor}
          sideOffset={8}
          align="end"
          collisionPadding={12}
          className="z-50 outline-none"
        >
          <Popover.Popup
            ref={popup}
            initialFocus={popup}
            finalFocus={anchor}
            className={cn(
              "m-0 box-border flex max-h-(--available-height) w-[min(780px,calc(100vw-24px))] flex-col rounded-sheet border border-solid border-border-default bg-bg-surface font-sans outline-none",
              "origin-[var(--transform-origin)] transition-[opacity,scale] duration-150 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none",
              FLOAT_SHADOW,
            )}
          >
            <Popover.Title className="sr-only">{title}</Popover.Title>
            <div className="min-h-0 overflow-y-auto px-4 pt-4 pb-3">{body}</div>
            <div className="flex items-center gap-3 px-6 pt-2 pb-4">{footer}</div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
