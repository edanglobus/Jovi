// Web Menu (Base UI): a row's or a page's actions. Base UI gives the menu roles, arrow keys,
// typeahead, Escape and focus back to the button.
import { Menu as Base } from "@base-ui/react/menu";
import { type ReactElement, useRef } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { ICON_BUTTON } from "./layer";
import { type MenuItem, MenuItems, POPUP } from "./MenuParts";
import { Tooltip } from "./Tooltip";

export type { MenuItem };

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
  const button = useRef<HTMLButtonElement>(null);
  const picked = useRef(false);
  // The focus goes back before the action, so a dialog the action opens keeps it and later gives it
  // back to the button. Base UI gives it back after the action, and takes it from that dialog.
  const pick = (item: MenuItem) => {
    picked.current = true;
    // A button that sticks to the foot of the window is really at the end of its list: the page would jump there.
    button.current?.focus({ preventScroll: true });
    item.onSelect?.();
  };
  return (
    <Base.Root
      defaultOpen={defaultOpen}
      open={open}
      onOpenChange={(next) => {
        if (next) picked.current = false;
        onOpenChange?.(next);
      }}
    >
      {trigger ? (
        <Base.Trigger ref={button} render={trigger} />
      ) : (
        <Tooltip words={label}>
          <Base.Trigger ref={button} aria-label={label} className={ICON_BUTTON}>
            <Icon name={icon} />
          </Base.Trigger>
        </Tooltip>
      )}
      <Base.Portal>
        <Base.Positioner sideOffset={4} align={align} className="z-50 outline-none">
          <Base.Popup finalFocus={() => !picked.current} className={cn(POPUP, className)}>
            <MenuItems items={items} onPick={pick} />
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
