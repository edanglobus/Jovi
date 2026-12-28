// What happened to a job, the phone's HistoryLine twin (B905): newest first, a dot in the color of its step.
import type { StepColor } from "@jovi/shared";
import { cn } from "./cn";
import { STEP_FILL } from "./step-classes";

export type DrawerEvent = { key: string; title: string; time: string; color: StepColor };

export function DrawerHistory({ events }: { events: readonly DrawerEvent[] }) {
  return (
    <ol className="m-0 list-none p-0">
      {events.map(({ key, title, time, color }) => (
        <li key={key} className="m-0 flex items-baseline gap-3 py-2 text-body-small">
          <span
            aria-hidden="true"
            className={cn("size-2.5 shrink-0 rounded-full", STEP_FILL[color])}
          />
          <span className="min-w-0 flex-1 wrap-anywhere text-text-primary">{title}</span>{" "}
          <span className="whitespace-nowrap text-text-tertiary tabular-nums">{time}</span>
        </li>
      ))}
    </ol>
  );
}
