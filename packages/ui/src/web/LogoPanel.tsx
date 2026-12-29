// Web LogoPanel (design/v4/servlex-look 14 and 37, log in): the whole panel in the day's blue, the logo's line
// drawn to its end and what the product is for. Beside a form with no log in yet, nowhere else.

import { cn } from "./cn";
import { DAY_BLUE } from "./DayCard";
import { LogoLine } from "./LogoLine";

export type LogoPanelProps = { title: string; body: string };

export function LogoPanel({ title, body }: LogoPanelProps) {
  return (
    <div
      className={cn(
        "box-border flex w-full flex-col items-center justify-center gap-10 rounded-sheet p-8 text-center font-sans",
        DAY_BLUE,
      )}
    >
      <LogoLine done={1} all={1} size={168} />
      <div>
        <p className="m-0 text-balance text-display text-day-text">{title}</p>
        <p className="m-0 mt-1 text-pretty text-body text-day-soft">{body}</p>
      </div>
    </div>
  );
}
