// Web ChosenBar (design/v4/servlex-look 27, Choose jobs): what can be done with the chosen lines, at the foot of the
// window while the list scrolls under it. Dark, as a toast, so it is no part of the list. In a grid it can stand before
// the lines, so the keyboard reaches it first; it still shows after them.
import type { ReactElement } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLOAT_SHADOW } from "./layer";
import { Menu, type MenuItem } from "./Menu";

export type ChosenAction = {
  label: string;
  icon?: IconName;
  /** A list to pick from in place of `onPress`. */
  items?: MenuItem[];
  onPress?: () => void;
};

export type ChosenBarProps = {
  /** "3 chosen". */
  count: string;
  /** Names the bar: "Chosen jobs". */
  label: string;
  actions: readonly ChosenAction[];
  clear: { label: string; onPress: () => void };
};

const ACTION =
  "m-0 inline-flex h-9 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border-0 bg-transparent px-3 font-sans text-label text-text-on-action outline-none hover:bg-[color-mix(in_srgb,currentColor_16%,transparent)] focus-visible:outline-2 focus-visible:outline-text-on-action focus-visible:outline-solid data-popup-open:bg-[color-mix(in_srgb,currentColor_16%,transparent)]";

const button = ({ label, icon, onPress }: ChosenAction): ReactElement => (
  <button type="button" onClick={onPress} className={ACTION}>
    {icon ? <Icon name={icon} size={16} /> : null}
    {label}
  </button>
);

export function ChosenBar({ count, label, actions, clear }: ChosenBarProps) {
  return (
    <section
      aria-label={label}
      className={cn(
        "sticky bottom-[calc(16px+var(--tab-bar-room,0px))] z-10 order-1 m-0 box-border flex max-w-full flex-wrap items-center gap-1 self-center justify-self-center rounded-[26px] bg-text-primary py-2 ps-5 pe-2 font-sans text-text-on-action",
        FLOAT_SHADOW,
      )}
    >
      <p className="m-0 pe-2 text-label tabular-nums">{count}</p>
      {actions.map((action) =>
        action.items ? (
          <Menu
            key={action.icon ?? action.label}
            label={action.label}
            items={action.items}
            align="start"
            trigger={button(action)}
          />
        ) : (
          <span key={action.icon ?? action.label} className="contents">
            {button(action)}
          </span>
        ),
      )}
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-current opacity-30" />
      {button({ label: clear.label, onPress: clear.onPress })}
    </section>
  );
}
