// Web EmptyNote (spec empty-states): a slim line over a page that keeps its frame with nothing in it
// yet, as the calendar does. For a page with no frame to keep, use EmptyState.
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLAT } from "./layer";

export type EmptyNoteProps = {
  icon: IconName;
  title: string;
  /** How to add the first one. */
  body: string;
};

export function EmptyNote({ icon, title, body }: EmptyNoteProps) {
  return (
    <section
      className={cn(
        "m-0 box-border flex items-center gap-3 rounded-card border border-solid border-border-default bg-bg-card px-4 py-3 font-sans",
        FLAT,
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-bg-selected text-text-primary"
      >
        <Icon name={icon} size={18} />
      </span>
      <div className="min-w-0">
        <h2 className="m-0 text-label text-text-primary">{title}</h2>
        <p className="m-0 text-body-small text-pretty text-text-secondary">{body}</p>
      </div>
    </section>
  );
}
