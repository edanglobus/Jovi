// The tabs of a Drawer (B905, design/v4/servlex-look/14-web.webp): one part of a job at a time. Base UI gives
// the roles and the arrow keys. A part that is not shown stays as it was, so nothing typed in it is lost.
import { Tabs as Base } from "@base-ui/react/tabs";
import { type ReactNode, useRef } from "react";

export type DrawerTabsProps = {
  /** Names the tabs for a screen reader. */
  label: string;
  items: readonly { value: string; label: string; content: ReactNode }[];
  value: string;
  onValueChange: (value: string) => void;
};

export function DrawerTabs({ label, items, value, onValueChange }: DrawerTabsProps) {
  const top = useRef<HTMLDivElement>(null);
  return (
    <Base.Root
      ref={top}
      value={value}
      onValueChange={(next) => {
        onValueChange(next as string);
        // From the end of a long part, the next one starts at its start.
        top.current?.scrollIntoView?.({ block: "nearest" });
      }}
    >
      <Base.List
        aria-label={label}
        className="sticky -top-4 z-10 -mx-1 mb-4 box-border flex gap-0.5 rounded-sheet border-4 border-solid border-bg-surface bg-bg-selected p-[3px]"
      >
        {items.map((item) => (
          <Base.Tab
            key={item.value}
            value={item.value}
            className="m-0 box-border h-8 min-w-0 flex-auto cursor-pointer truncate rounded-badge border border-solid border-transparent bg-transparent px-2 font-sans text-label font-[500] text-text-secondary outline-none hover:text-text-primary focus-visible:ring-[3px] focus-visible:ring-focus-ring data-active:bg-bg-surface data-active:font-[600] data-active:text-text-primary data-active:shadow-[0_1px_2px_color-mix(in_oklab,var(--color-text-primary)_12%,transparent)] dark:data-active:border-border-strong dark:data-active:shadow-none"
          >
            {item.label}
          </Base.Tab>
        ))}
      </Base.List>
      {items.map((item) => (
        <Base.Panel key={item.value} value={item.value} keepMounted className="outline-none">
          {item.content}
        </Base.Panel>
      ))}
    </Base.Root>
  );
}
