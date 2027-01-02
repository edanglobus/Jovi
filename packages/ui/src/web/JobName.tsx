// The customer of a job's line, as the button that opens it, with the "You" sign of the person's own jobs.
import { LiveDot } from "./LiveDot";
import { Tooltip } from "./Tooltip";

export function JobName({
  title,
  mark,
  live,
  isOpen = false,
  onOpen,
}: {
  title: string;
  mark?: string | undefined;
  /** It is under way right now: a green dot after the title, read as these words ("Live now"). */
  live?: string | undefined;
  /** Its panel shows beside the list. */
  isOpen?: boolean;
  onOpen?: (() => void) | undefined;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {onOpen ? (
        <Tooltip words={title} onlyIfCut>
          <button
            type="button"
            aria-current={isOpen || undefined}
            onClick={onOpen}
            className="m-0 min-w-0 truncate cursor-pointer rounded-control border-0 bg-transparent p-0 text-start font-sans text-label text-text-primary outline-none hover:underline focus-visible:ring-4 focus-visible:ring-focus-ring"
          >
            {title}
          </button>
        </Tooltip>
      ) : (
        <Tooltip words={title} onlyIfCut>
          <span className="min-w-0 truncate text-label">{title}</span>
        </Tooltip>
      )}
      {live ? <LiveDot words={live} /> : null}
      {mark ? (
        <span className="shrink-0 rounded-full bg-bg-brand-selected px-2 text-caption leading-5 font-[600] text-text-link">
          {mark}
        </span>
      ) : null}
    </span>
  );
}
