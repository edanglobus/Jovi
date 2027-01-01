// One group of the Jobs tab (design/v4/calendar-customers/phone-jobs.png): a card, its count on the
// band, and a row per job with at most one button. The words come from jobs-tab.ts.
import { Button, GroupCard, JobRow as JobLine, ListRow, StepGroup } from "@jovi/ui";
import { memo } from "react";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import type { JobRow, JobRowGroup, RowButton, RowSwipe } from "../jobs-tab";

/** The two looks stand side by side until B920 (ADR 0028). Drawn again only when its own jobs change: a letter in the search box leaves it alone. */
export const JobGroup = memo(function JobGroup(props: GroupProps) {
  return useIsNewLook() ? <NewGroup {...props} /> : <OldGroup {...props} />;
});

type GroupProps = {
  group: JobRowGroup;
  /** Done today: only its band shows. */
  isClosed: boolean;
  /** Null: it stays open. */
  onToggle: (() => void) | null;
  onOpen: (row: JobRow) => void;
  onButton: (button: RowButton) => void;
  onSwipe: (swipe: RowSwipe) => void;
};

function NewGroup({ group, isClosed, onToggle, onOpen, onButton, onSwipe }: GroupProps) {
  const { title, count, color, end, rows, isFinished } = group;
  const jobs = count === undefined ? undefined : t("day.jobs", { count: Number(count) });
  return (
    <StepGroup
      {...(title !== undefined && { title })}
      color={color}
      end={end ?? jobs}
      more={
        isFinished && onToggle
          ? {
              label: t(isClosed ? "search.group.showDone" : "search.group.hideDone"),
              onPress: onToggle,
            }
          : undefined
      }
    >
      {(isClosed ? [] : rows).map((row) => {
        const { button } = row;
        return (
          <JobLine
            key={row.id}
            {...row.look}
            swipe={row.swipe.map((one) => ({
              id: one.id,
              label: one.label,
              icon: one.icon,
              onPress: () => onSwipe(one),
            }))}
            onPress={row.opens ? () => onOpen(row) : undefined}
            action={
              button
                ? { label: button.label, spoken: button.name, onPress: () => onButton(button) }
                : undefined
            }
          />
        );
      })}
    </StepGroup>
  );
}

function OldGroup({ group, isClosed, onToggle, onOpen, onButton }: GroupProps) {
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
}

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
