// The groups of the jobs to settle (design v4 phone-12): customers with Mark paid, then each tech with
// Settle up on the band. 2 jobs show, then "4 more jobs".
import { type SettleGroup, settleGroupJobs, tokens } from "@jovi/shared";
import { Button, GroupCard, ListRow, TextLink, themed, JobRow as UiJobRow } from "@jovi/ui";
import { useState } from "react";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import {
  type SettleGroupView,
  type SettleJobView,
  type SettleLook,
  settleGroupView,
  settleJobView,
  type ToPay,
} from "../jobs-to-settle";

type Acts = {
  /** False on a saved list: its buttons are off. */
  canSend: boolean;
  onSettleUp: (tech: NonNullable<SettleGroupView["settle"]>) => void;
  onMarkPaid: (toPay: ToPay) => void;
  /** A tech's own page, for the jobs past what the API sends. */
  onTech: (techId: string) => void;
};

export function SettleGroups({
  groups,
  look,
  ...acts
}: Acts & { groups: SettleGroup[]; look: SettleLook }) {
  return groups.map((group) => (
    <Group key={group.techId ?? group.kind} group={group} groups={groups} look={look} {...acts} />
  ));
}

function Group({
  group,
  groups,
  look,
  canSend,
  onSettleUp,
  onMarkPaid,
  onTech,
}: Acts & { group: SettleGroup; groups: SettleGroup[]; look: SettleLook }) {
  const [isOpen, setIsOpen] = useState(false);
  const { title, titleStep, line, amount, settle } = settleGroupView(group, look, groups);
  const { jobs, hidden, elsewhere } = settleGroupJobs(group, isOpen);
  const { techId } = group;
  const isCutOff = elsewhere > 0 && techId === null;
  return (
    <GroupCard
      title={title}
      titleStep={titleStep}
      line={line}
      {...(amount !== undefined && { amount })}
      hasBoxedAction
      action={
        settle ? (
          <Button
            variant="secondary"
            size="sm"
            aria-label={settle.spoken}
            disabled={!canSend}
            onPress={() => onSettleUp(settle)}
          >
            {t("money.owner.settleUp")}
          </Button>
        ) : undefined
      }
      // The phone has no list of every unpaid invoice yet.
      {...(isCutOff && { note: t("money.toSettle.moreOnWeb", { count: elsewhere }) })}
    >
      {jobs.map((job) => (
        <JobRow
          key={job.jobId}
          job={settleJobView(job, look)}
          canSend={canSend}
          onMarkPaid={onMarkPaid}
        />
      ))}
      {hidden > 0 ? <More count={hidden} onPress={() => setIsOpen(true)} /> : null}
      {elsewhere > 0 && techId !== null ? (
        <More count={elsewhere} onPress={() => onTech(techId)} />
      ) : null}
    </GroupCard>
  );
}

function More({ count, onPress }: { count: number; onPress: () => void }) {
  const styles = useStyles();
  const isNewLook = useIsNewLook();
  return (
    <View style={styles.more}>
      <TextLink onPress={onPress}>
        {t(isNewLook ? "money.toSettle.showMore" : "money.toSettle.more", { count })}
      </TextLink>
    </View>
  );
}

function JobRow({
  job,
  canSend,
  onMarkPaid,
}: {
  job: SettleJobView;
  canSend: boolean;
  onMarkPaid: Acts["onMarkPaid"];
}) {
  const styles = useStyles();
  const isNewLook = useIsNewLook();
  const { title, line, isLate, amount, toPay } = job;
  if (isNewLook) {
    const end = amount && { top: amount.text, ...(amount.owes && { under: amount.owes }) };
    return (
      <UiJobRow
        title={title}
        line={line}
        lineColor={isLate ? "late" : undefined}
        end={end ?? undefined}
        action={
          toPay
            ? {
                label: t("money.markPaid.button"),
                spoken: t("money.markPaid.for", { name: title }),
                disabled: !canSend,
                onPress: () => onMarkPaid(toPay),
              }
            : undefined
        }
      />
    );
  }
  return (
    <ListRow
      title={title}
      line={line}
      tone={isLate ? "warning" : "neutral"}
      end={
        toPay ? (
          <Button
            variant="secondary"
            size="sm"
            aria-label={t("money.markPaid.for", { name: title })}
            disabled={!canSend}
            onPress={() => onMarkPaid(toPay)}
          >
            {t("money.markPaid.button")}
          </Button>
        ) : amount ? (
          <View style={styles.end}>
            <Text style={styles.amount}>{amount.text}</Text>
            {amount.owes ? <Text style={styles.owes}>{amount.owes}</Text> : null}
          </View>
        ) : null
      }
    />
  );
}

const useStyles = themed((colors) => ({
  more: { alignItems: "center", paddingVertical: tokens.space[3] },
  end: { alignItems: "flex-end" },
  amount: {
    ...tokens.text.body,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    color: colors.text.primary,
  },
  owes: { ...tokens.text.bodySmall, color: colors.text.tertiary },
}));
