// The dark words of a Tooltip (Base UI places them), apart so the web's first load doesn't wait for them.
import { Tooltip as Base } from "@base-ui/react/tooltip";
import { useEffect } from "react";

export type TooltipWordsProps = {
  words: string;
  /** A calmer second line. */
  more?: string | undefined;
  side?: "top" | "right" | "bottom" | "left";
  over: Element;
  onEscape: () => void;
};

export function TooltipWords({ words, more, side = "top", over, onEscape }: TooltipWordsProps) {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === "Escape") onEscape();
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, [onEscape]);
  return (
    <Base.Root open>
      <Base.Portal>
        <Base.Positioner
          anchor={over}
          side={side}
          sideOffset={6}
          className="pointer-events-none z-[70]"
        >
          <Base.Popup
            data-tooltip=""
            className="m-0 box-border max-w-[260px] rounded-control bg-text-primary px-2.5 py-1.5 font-sans text-caption text-text-on-action transition-opacity duration-100 data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            <p className="m-0 font-[500] wrap-anywhere">{words}</p>
            {more ? <p className="m-0 mt-0.5 wrap-anywhere opacity-75">{more}</p> : null}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
