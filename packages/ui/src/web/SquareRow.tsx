// Web SquareRow (design v4 insights): one square per thing counted, as the last 10 estimates. Drawn
// only: the card's title and rows say the same in words.
import { CHART_TONES, type ChartTone } from "./ChartLink";
import { cn } from "./cn";

export type SquareRowProps = {
  /** One square each, in this order. */
  tones: readonly ChartTone[];
};

export function SquareRow({ tones }: SquareRowProps) {
  return (
    <div aria-hidden="true" className="flex items-start gap-1">
      {tones.map((tone, index) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: squares have no name and keep their places
          key={index}
          className={cn("aspect-square min-w-0 basis-7 rounded-[6px]", CHART_TONES[tone])}
        />
      ))}
    </div>
  );
}
