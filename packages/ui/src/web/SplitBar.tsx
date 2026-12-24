// Web SplitBar (design v4 insights): the parts of one amount in a bar, each named under it, unless the
// card names them itself.
import { CHART_TONES, type ChartTone } from "./ChartLink";
import { cn } from "./cn";

export type SplitBarProps = {
  parts: readonly {
    id: string;
    label: string;
    value: string;
    /** Its share of the bar, 0 to 1. */
    size: number;
    tone: ChartTone;
  }[];
  /** No words under the bar: the card has a row per part, as a BarList with the same tones. */
  hideWords?: boolean;
};

export function SplitBar({ parts, hideWords = false }: SplitBarProps) {
  return (
    <div className="flex flex-col gap-2 font-sans">
      <div
        aria-hidden="true"
        className={cn("flex gap-0.5 overflow-clip rounded-[6px]", hideWords ? "h-7" : "h-11")}
      >
        {parts.some((part) => part.size > 0) ? (
          parts.map((part) =>
            part.size > 0 ? (
              <div
                key={part.id}
                className={cn("min-w-1 basis-0 rounded-[6px]", CHART_TONES[part.tone])}
                style={{ flexGrow: part.size }}
              />
            ) : null,
          )
        ) : (
          <div className="flex-1 bg-chart-none" />
        )}
      </div>
      {hideWords ? null : (
        <dl className="m-0 flex flex-wrap justify-between gap-x-4 gap-y-2">
          {parts.map((part) => (
            <div key={part.id} className="min-w-0 not-first:last:text-end">
              <dt className="m-0 text-body-small text-text-secondary">{part.label}</dt>
              <dd className="m-0 text-body-small font-[600] text-text-primary tabular-nums wrap-anywhere">
                {part.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
