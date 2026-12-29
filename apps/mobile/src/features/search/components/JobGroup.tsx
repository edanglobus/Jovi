// One group of the Jobs tab (design/v4/calendar-customers/phone-jobs.png): a card, its count on the
// band, and a row per job with at most one button. The words come from jobs-tab.ts.
import { Button, GroupCard, JobRow as JobLine, ListRow, StepGroup } from "@jovi/ui";
import { memo } from "react";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { GROUP_COLORS } from "../jobs-look";
import type { JobRow, JobRowGroup, RowButton } from "../jobs-tab";

/** The two looks stand side by side until B920 (ADR 0028). Drawn again only when its own jobs change: a letter in the search box leaves it alone. */
export const JobGroup = memo(function JobGroup(props: GroupProps) {
  return useIsNewLook() ? <NewGroup {...props} /> : <OldGroup {...props} />;
});

type GroupProps = {
  group: JobRowGroup;
  /** Every job of the list is not paid, so every title is red in the new look. */
  isUnpaid: boolean;
  /** Done today: only its band shows. */
  isClosed: boolean;
  /** Null: it stays open. */
  onToggle: (() => void) | null;
  onOpen: (row: JobRow) => void;
  onButton: (button: RowButton) => void;
};

function NewGroup({ group, isUnpaid, isClosed, onToggle, onOpen, onButton }: GroupProps) {
  const { title, count, color, rows, isFinished } = group;
  return (
    <StepGroup
      {...(title !== undefined && { title })}
      color={isUnpaid ? GROUP_COLORS.unpaid : color}
      end={count === undefined ? undefined : t("day.jobs", { count: Number(count) })}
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
