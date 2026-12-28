// The customer of a job's line, as the button that opens it, with the "You" sign of the person's own jobs.
export function JobName({
  title,
  mark,
  isOpen = false,
  onOpen,
}: {
  title: string;
  mark?: string | undefined;
  /** Its panel shows beside the list. */
  isOpen?: boolean;
  onOpen?: (() => void) | undefined;
}) {
  const name = <span className="block truncate">{title}</span>;
  return (
    <span className="flex min-w-0 items-center gap-2">
      {onOpen ? (
        <button
          type="button"
          aria-current={isOpen || undefined}
          onClick={onOpen}
          className="m-0 min-w-0 cursor-pointer rounded-control border-0 bg-transparent p-0 text-start font-sans text-label text-text-primary outline-none hover:underline focus-visible:ring-4 focus-visible:ring-focus-ring"
        >
          {name}
        </button>
      ) : (
        <span className="min-w-0 text-label">{name}</span>
      )}
      {mark ? (
        <span className="shrink-0 rounded-full bg-bg-brand-selected px-2 text-caption leading-5 font-[600] text-text-link">
          {mark}
        </span>
      ) : null}
    </span>
  );
}
