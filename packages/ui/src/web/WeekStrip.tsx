// Web WeekStrip (design/v4/servlex-look/14-web.webp, Calendar): seven days, one picked, each with how full it is.
// In a phone's window a dot stands for the words. Base UI's radio group brings the arrow keys.
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { cn } from "./cn";

export type WeekStripDay = {
  /** `yyyy-mm-dd` */
  id: string;
  /** "Mon", or "Today". */
  weekday: string;
  /** "28" */
  date: string;
  /** "2 need a tech", "3 jobs", "Free"; left out while not known. */
  words?: string | undefined;
  /** needs: somebody has to act. busy: it has jobs. */
  tone: "needs" | "busy" | "free";
};

export type WeekStripProps = {
  /** Names the group for screen readers. */
  label: string;
  days: readonly WeekStripDay[];
  value: string;
  onValueChange: (day: string) => void;
};

const DOT = { needs: "bg-step-needs-tech", busy: "bg-step-accepted", free: "bg-transparent" };

export function WeekStrip({ label, days, value, onValueChange }: WeekStripProps) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => onValueChange(next as string)}
      className="grid grid-cols-7 gap-2 font-sans max-[600px]:gap-1"
    >
      {days.map(({ id, weekday, date, words, tone }) => (
        <Radio.Root
          key={id}
          value={id}
          data-strip-day={id}
          className="group m-0 box-border flex min-h-[52px] min-w-0 cursor-pointer select-none flex-col items-center justify-center gap-0.5 rounded-control border-2 border-solid border-transparent bg-(--pill-fill,var(--color-bg-selected)) px-1 text-text-primary outline-none hover:border-border-strong focus-visible:ring-4 focus-visible:ring-focus-ring data-checked:border-fg-brand data-checked:bg-bg-brand-subtle data-checked:text-text-link"
        >
          <span className="flex max-w-full items-center gap-1 text-label leading-5 whitespace-nowrap tabular-nums max-[600px]:flex-col max-[600px]:gap-0 max-[600px]:text-caption">
            <span className="truncate">{weekday}</span>{" "}
            <span className="max-[600px]:text-body max-[600px]:font-[600]">{date}</span>
          </span>{" "}
          <span
            className={cn(
              "block min-h-4 max-w-full truncate text-caption leading-4 font-[400] max-[600px]:sr-only",
              tone === "needs" ? "text-step-needs-tech-text" : "text-text-secondary",
            )}
          >
            {words}
          </span>
          <span
            aria-hidden="true"
            className={cn("size-1.5 rounded-full min-[601px]:hidden", DOT[tone])}
          />
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
