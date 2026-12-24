// Web ChartLegend (design v4 insights): what each look in a chart means, at the end of its card's title.
import { type ChartTone, ToneSquare } from "./ChartLink";

export type ChartLegendProps = { items: readonly { label: string; tone: ChartTone }[] };

export function ChartLegend({ items }: ChartLegendProps) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 font-sans text-body-small text-text-secondary">
      {items.map(({ label, tone }) => (
        <span key={label} className="inline-flex items-center gap-2">
          <ToneSquare tone={tone} />
          <span>{label}</span>
        </span>
      ))}
    </div>
  );
}
