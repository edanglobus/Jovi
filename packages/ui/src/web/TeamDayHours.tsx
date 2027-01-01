// Web TeamDayHours (B954, design/v4/servlex-look, picture 55): the hours under a list of TeamDay. A line is too
// short for 24 hours, so ten of them show, and all the lines move with the hours.
import {
  type CSSProperties,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
  type WheelEvent,
} from "react";
import { Button } from "./Button";
import { cn } from "./cn";
import { hoursFrom } from "./day-place";

const DAY = 24;
const HOURS_SHOWN = 10;
/** The whole day, next to the ten hours that show. */
export const DAY_WIDTH = `${(DAY / HOURS_SHOWN) * 100}%`;
/** How far the day was moved, in percent of the whole day. Each TeamDay reads it. */
export const DAY_SHIFT = "--day-shift";
/** Words this far apart never touch. */
const WORDS_EVERY = 4;
/** From here on, as a part of what shows, the words would be cut at the end. */
const LAST_WHOLE = 0.86;
/** What an arrow moves. */
const HOURS_MOVED = 4;
/** The most that can be out of sight before what shows. */
const FURTHEST = (DAY - HOURS_SHOWN) / DAY;

const isCut = (at: number, shift: number) => {
  const place = ((at / DAY - shift) * DAY) / HOURS_SHOWN;
  return at !== DAY && ((place < -0.001 && place > -1) || (place > LAST_WHOLE && place < 1));
};

export type TeamDayHoursProps = {
  /** What moves, for screen readers: "Hours of the day". */
  label: string;
  /** "12 AM" and on, the midnight after the day too. */
  hours: readonly string[];
  /** The first hour in view when it opens. */
  opensAt: number;
  /** "Earlier" and "Later". */
  earlier: string;
  later: string;
  /** The TeamDay of each person. */
  children: ReactNode;
};

export function TeamDayHours({
  label,
  hours,
  opensAt,
  earlier,
  later,
  children,
}: TeamDayHoursProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(Math.min(opensAt / DAY, FURTHEST));
  const opened = useRef(shift);
  // Once: the clock or a new read leaves the hours where the person put them.
  useLayoutEffect(() => {
    const box = scroller.current;
    if (box) box.scrollLeft = opened.current * box.scrollWidth;
  }, []);
  const onScroll = () => {
    const box = scroller.current;
    if (box && box.scrollWidth > 0) setShift(box.scrollLeft / box.scrollWidth);
  };
  const move = (by: number) => {
    const box = scroller.current;
    // `scroll-smooth` on the box moves it softly.
    if (box) box.scrollLeft += (by / DAY) * box.scrollWidth;
  };
  const onWheel = ({ deltaX, deltaY, target }: WheelEvent) => {
    const box = scroller.current;
    // The hours scroll by themselves; up and down stays the page's.
    if (!box || Math.abs(deltaX) <= Math.abs(deltaY) || box.contains(target as Node)) return;
    box.scrollLeft += deltaX;
  };
  const arrow = (icon: "chevron-back" | "chevron-forward", name: string, isEnd: boolean) => (
    <Button
      variant="soft"
      size="sm"
      icon={icon}
      aria-label={name}
      // Off, not gone: the focus stays on it.
      aria-disabled={isEnd}
      onClick={() => move(icon === "chevron-back" ? -HOURS_MOVED : HOURS_MOVED)}
      className="size-8 shrink-0 px-0"
    />
  );
  return (
    <div
      onWheel={onWheel}
      style={{ [DAY_SHIFT]: `${shift * 100}%` } as CSSProperties}
      className="grid min-w-0 gap-2 font-sans"
    >
      {children}
      {/* As wide as the lines over it. */}
      <div className="px-3.5">
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset draws its own frame */}
        <div
          ref={scroller}
          role="group"
          aria-label={label}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: what scrolls is moved with the arrow keys
          tabIndex={0}
          onScroll={onScroll}
          className="motion-safe:scroll-smooth overflow-x-auto rounded-control outline-none focus-visible:ring-4 focus-visible:ring-focus-ring [scrollbar-width:none]"
        >
          <div className="relative h-[18px]" style={{ inlineSize: DAY_WIDTH }}>
            {hoursFrom(0, hours)
              .filter(({ at }) => at % WORDS_EVERY === 0)
              .map(({ at, words }) => (
                <span
                  key={at}
                  style={
                    at === DAY
                      ? { insetInlineEnd: 0 }
                      : { insetInlineStart: `${(at / DAY) * 100}%` }
                  }
                  className={cn(
                    "absolute text-[13px] leading-[18px] whitespace-nowrap text-text-secondary",
                    isCut(at, shift) && "invisible",
                  )}
                >
                  {words}
                </span>
              ))}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 px-1.5">
        {arrow("chevron-back", earlier, shift <= 0.001)}
        <span aria-hidden="true" className="relative h-1.5 flex-1 rounded-full bg-bg-selected">
          <span
            style={{
              insetInlineStart: `${shift * 100}%`,
              inlineSize: `${(HOURS_SHOWN / DAY) * 100}%`,
            }}
            className="absolute inset-y-0 rounded-full bg-border-strong"
          />
        </span>
        {arrow("chevron-forward", later, shift >= FURTHEST - 0.001)}
      </div>
    </div>
  );
}
