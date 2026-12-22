// The two-line cell of the web DataTable (design/v4/jobs-table.png): apps can't style with classes.
import { cn } from "./cn";

export type DataTableTextProps = {
  top: string;
  bottom?: string;
  /** Colors the last line: error (late) or warning (unpaid). */
  tone?: "error" | "warning";
  /** Grays `top` ("No charge"). */
  muted?: boolean;
};

const TONES = { error: "text-status-danger", warning: "text-status-warning" };

export function DataTableText({ top, bottom, tone, muted }: DataTableTextProps) {
  const toned = tone && TONES[tone];
  return (
    <span className="flex flex-col font-sans tabular-nums">
      <span
        className={cn(
          "text-body-small",
          muted ? "font-[400] text-text-tertiary" : "font-[500] text-text-primary",
          bottom === undefined && toned,
        )}
      >
        {top}
      </span>
      {bottom === undefined ? null : (
        <span className={cn("text-[13px] font-[400] leading-5 text-text-tertiary", toned)}>
          {bottom}
        </span>
      )}
    </span>
  );
}
