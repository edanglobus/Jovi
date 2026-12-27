// History card: status changes oldest first, each with its time. Words in ../past-job.ts.
import { GroupCard, ListRow } from "@jovi/ui";
import type { TimelineLine } from "../past-job";

export function TimelineCard({ card }: { card: { title: string; lines: TimelineLine[] } }) {
  return (
    <GroupCard title={card.title}>
      {card.lines.map((line, at) => (
        // Two lines may read the same, so the place keeps keys apart.
        // biome-ignore lint/suspicious/noArrayIndexKey: the list never reorders
        <ListRow key={at} accessible title={line.label} value={line.time} />
      ))}
    </GroupCard>
  );
}
