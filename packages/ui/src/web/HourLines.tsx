// Web HourLines (design/v4/empty-states/web-today.png): a day's hours with nothing on them, so an
// open day still looks like a day. The hours are only the background: silent to screen readers.
export type HourLinesProps = {
  /** "9 AM", in order. */
  hours: readonly string[];
};

export function HourLines({ hours }: HourLinesProps) {
  return (
    <div
      aria-hidden="true"
      className="border-0 border-t border-solid border-border-default py-2 font-sans"
    >
      {hours.map((hour) => (
        <div key={hour} className="flex h-12 items-center gap-4 px-4 @min-[400px]:px-6">
          <span className="w-12 shrink-0 text-[13px] leading-5 text-text-tertiary tabular-nums">
            {hour}
          </span>
          <span className="flex-1 border-0 border-t border-solid border-border-default" />
        </div>
      ))}
    </div>
  );
}
