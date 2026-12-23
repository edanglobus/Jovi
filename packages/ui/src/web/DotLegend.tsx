// Web DotLegend (design v4 web-calendar-week): what each status dot means, in one line.
import { Badge, type BadgeTone } from "./Badge";

export type DotLegendProps = {
  items: readonly { words: string; tone: BadgeTone; hollow?: boolean | undefined }[];
};

export function DotLegend({ items }: DotLegendProps) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0 font-sans">
      {items.map(({ words, tone, hollow }) => (
        <li key={words} className="flex">
          <Badge tone={tone} hollow={hollow} className="gap-2 text-body-small font-[400]">
            {words}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
