import { ReadNote } from "../../shell";
import type { OwnerJobStateCard } from "../owner-job";

/** What Edit job, Close job and the job type sheet say while their read has nothing to show. */
export function JobStateNote({ card, onRetry }: { card: OwnerJobStateCard; onRetry: () => void }) {
  return (
    <ReadNote
      text={card.title}
      line={card.body ?? undefined}
      isError={card.tone === "danger"}
      retry={card.action ? { label: card.action.label, onPress: onRetry } : undefined}
    />
  );
}
