// Web DayCard (design/v4/servlex-look, Today): the one blue card. The logo is how much of the day is
// done, then the one thing that matters now, then the day's numbers. On Today, and on Money without the logo.
import { cn } from "./cn";
import { LogoLine } from "./LogoLine";

export type DayCardProps = {
  /** `label` is what a screen reader hears of the logo: "3 of 8 jobs done". */
  progress?: { label: string; done: number; all: number };
  title: string;
  line?: string | undefined;
  /** `spoken` when the word alone says too little: "Assign Nina Patel". */
  action?: { label: string; spoken?: string; onPress: () => void } | undefined;
  /** At the end, "$1,575" over "booked today"; under the words when narrow. */
  numbers?: readonly { value: string; label: string; notes?: readonly string[] }[];
};

/** The one blue, also of LogoPanel. */
export const DAY_BLUE =
  "bg-day-middle bg-linear-[135deg] from-day-from via-day-middle via-45% to-day-to";

export function DayCard({ progress, title, line, action, numbers = [] }: DayCardProps) {
  return (
    <div className="@container m-0 font-sans">
      <div
        className={cn(
          "box-border flex min-h-18 flex-wrap items-center gap-x-4 gap-y-2 rounded-[18px] px-5 py-3",
          DAY_BLUE,
        )}
      >
        {progress ? (
          <span role="img" aria-label={progress.label} className="flex">
            <LogoLine done={progress.done} all={progress.all} size={42} />
          </span>
        ) : null}
        {/* Read again when the most urgent thing changes. */}
        <div aria-live="polite" className="min-w-0 flex-1 basis-40">
          <p className="m-0 text-title leading-[24px] text-day-text">{title}</p>
          {line ? <p className="m-0 text-body-small text-day-soft">{line}</p> : null}
        </div>
        {action ? (
          <button
            type="button"
            aria-label={action.spoken}
            onClick={action.onPress}
            className="m-0 h-9 cursor-pointer rounded-full border-0 bg-day-action px-4 font-sans text-label text-day-action-text outline-none hover:opacity-90 active:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-day-text focus-visible:outline-solid"
          >
            {action.label}
          </button>
        ) : null}
        {numbers.length > 0 ? (
          <dl className="m-0 flex basis-full justify-between gap-3 @min-[680px]:basis-auto @min-[680px]:gap-5">
            {numbers.map(({ value, label, notes = [] }, index) => (
              <div
                key={label}
                className={cn(
                  "flex flex-col-reverse",
                  index > 0 && "border-0 border-s border-solid border-day-track ps-3",
                  "@min-[680px]:border-0 @min-[680px]:border-s @min-[680px]:border-solid @min-[680px]:border-day-track @min-[680px]:ps-5",
                )}
              >
                <dt className="m-0 text-body-small text-day-soft">
                  {label}
                  {notes.map((note) => (
                    <span key={note} className="block text-caption">
                      {note}
                    </span>
                  ))}
                </dt>
                <dd className="m-0 text-body leading-[22px] font-[600] text-day-text tabular-nums">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </div>
  );
}
