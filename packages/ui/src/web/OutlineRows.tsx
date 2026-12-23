// Web OutlineRows (design/v4/empty-states): the shape of the rows to come, under an `EmptyRow`.
// Still and fading out, so it never reads as loading (that is `Skeleton`); silent to screen readers.
import { cn } from "./cn";

/** How much of each row is left; as many as there are rows. */
export const OUTLINE_FADE = [0.9, 0.6, 0.35, 0.15];

const TOP_WIDTHS = ["w-[62%]", "w-[48%]", "w-[56%]", "w-[44%]"];
const BOTTOM_WIDTHS = ["w-[44%]", "w-[58%]", "w-[38%]", "w-[50%]"];

const BAR = "block h-[9px] rounded-full bg-border-default";
const THIN_BAR = "mt-[9px] block h-[7px] rounded-full bg-bg-selected";

export type OutlineShape = "lines" | "line" | "person";

/** One cell of an outline row: two lines, one, or a person's circle and name. */
export function OutlineCell({
  shape = "lines",
  index,
  atEnd = false,
}: {
  shape?: OutlineShape | undefined;
  index: number;
  atEnd?: boolean;
}) {
  const top = TOP_WIDTHS[index % TOP_WIDTHS.length];
  if (shape === "person") {
    return (
      <span className="flex items-center gap-2">
        <span className="size-7 shrink-0 rounded-full bg-bg-selected" />
        <span className={cn(BAR, top)} />
      </span>
    );
  }
  return (
    <span className={cn("flex flex-col", atEnd && "items-end")}>
      <span className={cn(BAR, top)} />
      {shape === "lines" ? (
        <span className={cn(THIN_BAR, BOTTOM_WIDTHS[index % BOTTOM_WIDTHS.length])} />
      ) : null}
    </span>
  );
}

export type OutlineRowsProps = {
  /** 1 to 4. */
  rows?: number;
};

export function OutlineRows({ rows = 3 }: OutlineRowsProps) {
  return (
    <div aria-hidden="true">
      {OUTLINE_FADE.slice(0, rows).map((opacity, i) => (
        <div
          key={opacity}
          style={{ opacity }}
          className="flex h-16 items-center gap-4 border-0 border-t border-solid border-border-default px-4 @min-[400px]:px-[var(--empty-row-x,20px)]"
        >
          <div className="flex-1">
            <OutlineCell index={i} />
          </div>
          <span className={cn(BAR, "w-11")} />
        </div>
      ))}
    </div>
  );
}
