// Web Menu (Base UI): a row's or a page's actions. Base UI gives the menu roles, arrow keys,
// typeahead, Escape and focus back to the button.
import { Menu as Base } from "@base-ui/react/menu";
import { type ReactElement, useRef } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLOAT_SHADOW, ICON_BUTTON } from "./layer";
import { Tooltip } from "./Tooltip";

export type MenuItem = {
  label: string;
  /** With `href` too: what else a press does. */
  onSelect?: () => void;
  /** A place on the web: a real link that opens in a new tab. */
  href?: string;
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

const ITEM =
  "flex h-9 cursor-pointer select-none items-center gap-2 rounded-control px-3 text-body-small text-text-primary no-underline outline-none data-highlighted:bg-bg-selected data-disabled:cursor-default data-disabled:opacity-50";

const Words = ({ icon, label, checked }: MenuItem) => (
  <>
    {icon ? <Icon name={icon} size={16} /> : null}
    {label}
    {checked ? (
      <span className="ms-auto flex">
        <Icon name="check" size={16} />
      </span>
    ) : null}
  </>
);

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
          <Base.Popup
            finalFocus={() => !picked.current}
            className={cn(
              "m-0 box-border max-h-(--available-height) min-w-[180px] origin-[var(--transform-origin)] rounded-card border border-border-default bg-bg-surface overflow-y-auto p-1 font-sans outline-none",
              "transition-[opacity,scale] duration-150 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none",
              FLOAT_SHADOW,
              className,
            )}
          >
            {items.map((item) =>
              item.href ? (
                <Base.LinkItem
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  closeOnClick
                  onClick={() => pick(item)}
                  className={ITEM}
                >
                  <Words {...item} />
                </Base.LinkItem>
              ) : (
                <Base.Item
                  key={item.label}
                  disabled={item.disabled}
                  onClick={() => pick(item)}
                  {...(item.checked !== undefined && {
                    role: "menuitemradio",
                    "aria-checked": item.checked,
                  })}
                  className={cn(ITEM, item.destructive && "text-status-danger")}
                >
                  <Words {...item} />
                </Base.Item>
              ),
            )}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
