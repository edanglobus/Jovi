// Web ContextMenu (Base UI): the menu of the right button over a list, at the pointer. One for the whole list. Never the
// only way to do something: a finger has no right button and a long press stays the phone's own.
import { ContextMenu as Base } from "@base-ui/react/context-menu";
import { type ReactElement, useRef } from "react";
import { type MenuItem, MenuItems, POPUP } from "./MenuParts";

export type ContextMenuProps = {
  label: string;
  /** What can be done with what `onAsk` was asked about. */
  items: readonly MenuItem[];
  /** What was pressed. Its answer is where the focus goes back to; null: the browser's own menu. */
  onAsk: (pressed: Element) => HTMLElement | null;
  /** The list. */
  children: ReactElement;
};

export function ContextMenu({ label, items, onAsk, children }: ContextMenuProps) {
  const back = useRef<HTMLElement | null>(null);
  const picked = useRef(false);
  return (
    <Base.Root>
      <Base.Trigger
        render={children}
        onTouchStart={(event) => event.preventBaseUIHandler()}
        onContextMenu={(event) => {
          // A long press sends this too, on Android.
          const isTouch = (event.nativeEvent as PointerEvent).pointerType === "touch";
          const to = isTouch ? null : onAsk(event.target as Element);
          if (to) {
            back.current = to;
            picked.current = false;
            return;
          }
          event.preventBaseUIHandler();
          // Base UI also stops the browser's menu from the document.
          event.nativeEvent.stopPropagation();
        }}
      />
      <Base.Portal>
        <Base.Positioner className="z-50 outline-none">
          <Base.Popup
            aria-label={label}
            className={POPUP}
            finalFocus={() => (picked.current ? false : (back.current ?? true))}
          >
            <MenuItems
              items={items}
              onPick={(item) => {
                // As in Menu: the focus first, so a dialog that the action opens gives it back there.
                picked.current = true;
                back.current?.focus({ preventScroll: true });
                item.onSelect?.();
              }}
            />
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
