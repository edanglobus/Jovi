// One group of the Jobs tab (design/v4/calendar-customers/phone-jobs.png): a card, its count on the
// band, and a row per job with at most one button. The words come from jobs-tab.ts.
import { Button, GroupCard, ListRow } from "@jovi/ui";
import { memo } from "react";
import { t } from "../../../i18n";
import type { JobRow, JobRowGroup, RowButton } from "../jobs-tab";

/** Drawn again only when its own jobs change: a letter in the search box leaves it alone. */
export const JobGroup = memo(function JobGroup({
  group,
  isClosed,
  onToggle,
  onOpen,
  onButton,
}: {
  group: JobRowGroup;
  /** Done today: only its band shows. */
  isClosed: boolean;
  /** Null: it stays open. */
  onToggle: (() => void) | null;
  onOpen: (row: JobRow) => void;
  onButton: (button: RowButton) => void;
}) {
  return (
    <GroupCard
      title={group.title}
      count={group.count}
      action={
        group.isFinished && onToggle ? (
          <Toggle isClosed={isClosed} onToggle={onToggle} />
        ) : undefined
      }
    >
      {(isClosed ? [] : group.rows).map((row) => (
        <ListRow
          key={row.id}
          title={row.title}
          lead={row.lead ?? undefined}
          line={row.line}
          tone={row.tone}
          amount={row.amount ?? undefined}
          onPress={row.opens ? () => onOpen(row) : undefined}
          end={row.button ? <EndButton button={row.button} onPress={onButton} /> : undefined}
        />
      ))}
    </GroupCard>
  );
});

function Toggle({ isClosed, onToggle }: { isClosed: boolean; onToggle: () => void }) {
  return (
    <Button
      size="sm"
      variant="tertiary"
      aria-expanded={!isClosed}
      aria-label={t(isClosed ? "search.group.showDone" : "search.group.hideDone")}
      onPress={onToggle}
    >
      {t(isClosed ? "search.group.show" : "search.group.hide")}
    </Button>
  );
}

function EndButton({
  button,
  onPress,
}: {
  button: RowButton;
  onPress: (button: RowButton) => void;
}) {
  return (
    <Button size="sm" variant="secondary" aria-label={button.name} onPress={() => onPress(button)}>
      {button.label}
    </Button>
  );
}
