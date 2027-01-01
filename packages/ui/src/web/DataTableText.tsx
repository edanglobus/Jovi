// The two-line cell of the web DataTable (design/v4/jobs-table.png): apps can't style with classes.
import type { ReactElement } from "react";
import { Avatar } from "./Avatar";
import { cn } from "./cn";

export type DataTableTextProps = {
  top: string;
  /** Words, or words with a color of their own. */
  bottom?: string | ReactElement | undefined;
  /** Colors the last line: error (late) or warning (unpaid). */
  tone?: "error" | "warning";
  /** Grays `top` ("No charge"). */
  muted?: boolean;
  /** A person: their whole name, for the gray initials before the words. */
  avatar?: string | undefined;
};

const TONES = { error: "text-status-danger", warning: "text-status-warning" };

/** Each line stays on one line, cut with "…". */
export function DataTableText({ avatar, ...lines }: DataTableTextProps) {
  if (avatar === undefined) return <Lines {...lines} />;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden="true" className="flex shrink-0">
        <Avatar name={avatar} />
      </span>
      <Lines {...lines} />
    </span>
  );
}

function Lines({ top, bottom, tone, muted }: Omit<DataTableTextProps, "avatar">) {
  const toned = tone && TONES[tone];
  return (
    <span className="flex min-w-0 flex-col font-sans tabular-nums">
      <span
        title={top}
        className={cn(
          "truncate text-body-small",
          muted ? "font-[400] text-text-tertiary" : "font-[500] text-text-primary",
          // Who, as big as in a JobRow.
          bottom !== undefined && "phone:text-body phone:font-[600]",
          bottom === undefined && toned,
        )}
      >
        {top}
      </span>
      {bottom === undefined ? null : (
        <span
          {...(typeof bottom === "string" && { title: bottom })}
          className={cn("truncate text-[13px] font-[400] leading-5 text-text-tertiary", toned)}
        >
          {bottom}
        </span>
      )}
    </span>
  );
}
