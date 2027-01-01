// Several jobs of the calendar behind one press (B954): "3 done", "2 jobs", "3 more". It opens their names, and a
// name opens its job.
import { cn } from "./cn";
import { Menu } from "./Menu";

export type CalendarMenuJob = {
  id: string;
  title: string;
  /** "10:45 AM" */
  time: string;
  onOpen: () => void;
};

/** What the calendar says about several jobs at once. */
export type CalendarGroupWords = {
  /** "3 done" */
  done: (count: number) => string;
  /** "2 jobs" */
  jobs: (count: number) => string;
  /** "3 more" */
  more: (count: number) => string;
};

export function CalendarJobsMenu({
  words,
  line,
  name,
  jobs,
  className,
}: {
  words: string;
  /** Under the words: "11:01". */
  line?: string | undefined;
  /** Whose or of which day, for screen readers: "Chris Lane". */
  name: string;
  jobs: readonly CalendarMenuJob[];
  className?: string;
}) {
  return (
    <Menu
      label={words}
      align="start"
      trigger={
        <button
          type="button"
          data-job={jobs.map(({ id }) => id).join(" ")}
          aria-label={`${words}, ${name}`}
          className={cn(
            "m-0 box-border flex cursor-pointer flex-col items-start overflow-hidden rounded-control border-0 px-2.5 text-start font-sans text-label leading-4 outline-none hover:opacity-90 focus-visible:ring-4 focus-visible:ring-focus-ring",
            className,
          )}
        >
          <span className="block w-full truncate">{words}</span>
          {line ? (
            <span className="block w-full truncate text-caption leading-4 font-[400]">{line}</span>
          ) : null}
        </button>
      }
      items={jobs.map(({ id, title, time, onOpen }) => ({
        id,
        label: `${title}, ${time}`,
        onSelect: onOpen,
      }))}
    />
  );
}
