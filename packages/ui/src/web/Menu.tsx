// Web Menu (Base UI): a row's or a page's actions. Base UI gives the menu roles, arrow keys,
// typeahead, Escape and focus back to the button.
import { Menu as Base } from "@base-ui/react/menu";
import type { ReactElement } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLOAT_SHADOW, ICON_BUTTON } from "./layer";

export type MenuItem = {
  label: string;
  onSelect: () => void;
  icon?: IconName;
  /** Red text: the action removes or cancels something. */
  destructive?: boolean;
  disabled?: boolean;
  /** One choice of a set: read as picked or not, with a check when true. */
  checked?: boolean;
};

export type MenuProps = {
  /** Names the icon button ("Job actions"). */
  label: string;
  items: MenuItem[];
  /** The icon button's icon (`more`, the three dots). */
  icon?: IconName;
  /** Your own button instead of the icon button; it names itself. */
  trigger?: ReactElement;
  /** Opens on first render (stories and screenshots). */
  defaultOpen?: boolean;
  /** Pass both to keep the open state yourself. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Which edge of the button the menu lines up with (`end`). */
  align?: "start" | "end";
  className?: string;
};

export function Menu({
  label,
  items,
  icon = "more",
  trigger,
  defaultOpen,
  open,
  onOpenChange,
  align = "end",
  className,
}: MenuProps) {
  return (
    <Base.Root
      defaultOpen={defaultOpen}
      open={open}
      onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}
    >
      {trigger ? (
        <Base.Trigger render={trigger} />
      ) : (
        <Base.Trigger aria-label={label} className={ICON_BUTTON}>
          <Icon name={icon} />
        </Base.Trigger>
      )}
      <Base.Portal>
        <Base.Positioner sideOffset={4} align={align} className="z-50 outline-none">
          <Base.Popup
            className={cn(
              "m-0 box-border max-h-(--available-height) min-w-[180px] origin-[var(--transform-origin)] rounded-card border border-border-default bg-bg-surface overflow-y-auto p-1 font-sans outline-none",
              "transition-[opacity,scale] duration-150 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none",
              FLOAT_SHADOW,
              className,
            )}
          >
            {items.map((item) => (
              <Base.Item
                key={item.label}
                disabled={item.disabled}
                onClick={item.onSelect}
                {...(item.checked !== undefined && {
                  role: "menuitemradio",
                  "aria-checked": item.checked,
                })}
                className={cn(
                  "flex h-9 cursor-pointer select-none items-center gap-2 rounded-control px-3 text-body-small outline-none",
                  "data-highlighted:bg-bg-selected data-disabled:cursor-default data-disabled:opacity-50",
                  item.destructive ? "text-status-danger" : "text-text-primary",
                )}
              >
                {item.icon ? <Icon name={item.icon} size={16} /> : null}
                {item.label}
                {item.checked ? (
                  <span className="ms-auto flex">
                    <Icon name="check" size={16} />
                  </span>
                ) : null}
              </Base.Item>
            ))}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
