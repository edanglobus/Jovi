// One tech in the new look (B914, design/v4/servlex-look/8-the-business.webp): reach them, then their jobs of today, the money,
// days off, and the rest. One Save for the share and the notes, as today: ../tech.ts says what is sent.
import { type BoardJob, MAX_MEMBER_NOTES, type TeamMember } from "@jovi/shared";
import {
  ActionTiles,
  FormNote,
  GroupCard,
  Input,
  JobRow,
  ListRow,
  NewGroups,
  Segmented,
  ShareChoices,
} from "@jovi/ui";
import { type Href, router } from "expo-router";
import { type ComponentProps, useState } from "react";
import { t } from "../../../i18n";
import { CopyCard } from "../../copy-details";
import { useContactTiles } from "../../job-page";
import { EditPage, ReadNote } from "../../shell";
import type { useTech } from "../hooks/use-tech";
import { firstName } from "../invite-view";
import { memberName } from "../team";
import {
  type BalanceOf,
  type BoardRead,
  boardNow,
  type TechTab,
  teamNow,
  techJobs,
  techTabs,
} from "../team-look";
import type { shareView } from "../tech";
import { DaysOff } from "./DaysOff";

/** Given by the route: Today and a job's page lead back to this feature. */
export type TechToday = {
  read: BoardRead | undefined;
  /** Where a press on a job goes; null when it opens nothing for this person. */
  jobRouteFor: (job: BoardJob) => Href | null;
};

type Props = {
  businessId: string;
  member: TeamMember;
  back: ComponentProps<typeof EditPage>["back"];
  tech: ReturnType<typeof useTech>;
  share: ReturnType<typeof shareView>;
  daysOff: ComponentProps<typeof DaysOff>["read"];
  edit: ComponentProps<typeof DaysOff>["edit"];
  /** The person sees every balance of this business. */
  seesMoney: boolean;
  balanceOf: BalanceOf;
  /** Left out for a person who may not see every job. */
  today: TechToday | undefined;
};

export function NewTech(props: Props) {
  const { member, back, tech, daysOff, edit, today } = props;
  const tabs = techTabs({ jobs: today !== undefined, daysOff: daysOff.canRead });
  const [picked, setPicked] = useState<TechTab | null>(null);
  const tab = picked ?? tabs[0] ?? "more";
  const live = teamNow(boardNow(today?.read)).get(member.userId);
  const { tiles, hasFailed } = useContactTiles({ phone: member.phone, address: null });
  // What was typed in one part can be saved from every part.
  const hasFields = tab === "money" || tab === "more";
  return (
    <NewGroups>
      <EditPage
        back={back}
        title={memberName(member)}
        {...(live && { why: live.line })}
        problem={tech.failed}
        {...((hasFields || tech.isChanged) && {
          save: {
            label: t("team.tech.save"),
            isSaving: tech.isSending,
            disabled: !tech.isChanged,
            onPress: () => void tech.save(),
          },
        })}
      >
        <ActionTiles actions={tiles} />
        {hasFailed ? <FormNote tone="error">{t("team.tech.openFailed")}</FormNote> : null}
        <Segmented
          isRound
          label={t("team.look.tabs")}
          options={tabs.map((value) => ({ value, label: t(`team.look.tab.${value}`) }))}
          value={tab}
          onValueChange={setPicked}
        />
        {tab === "jobs" && today ? <Jobs {...today} userId={member.userId} /> : null}
        {tab === "money" ? <Money {...props} /> : null}
        {tab === "daysOff" ? <DaysOff member={member} read={daysOff} edit={edit} /> : null}
        {tab === "more" ? <More member={member} tech={tech} /> : null}
      </EditPage>
    </NewGroups>
  );
}

/** Their jobs of today, as Today has them. */
function Jobs({ read, jobRouteFor, userId }: TechToday & { userId: string }) {
  const now = boardNow(read);
  if (!now) {
    if (read?.state === "loading") return <GroupCard note={t("team.look.jobsLoading")} />;
    const retry = read && { label: t("team.retry"), onPress: read.refetch };
    return <ReadNote isError text={t("team.look.jobsFailed")} retry={retry} />;
  }
  const rows = techJobs(userId, now);
  if (rows.length === 0) return <GroupCard note={t("team.look.noneToday")} />;
  return (
    <GroupCard title={t("day.title")} titleStep="accepted">
      {rows.map(({ id, job, words }) => {
        const route = jobRouteFor(job);
        return <JobRow key={id} {...words} {...(route && { onPress: () => router.push(route) })} />;
      })}
    </GroupCard>
  );
}

function Money({ businessId, member, share, tech, seesMoney, balanceOf }: Props) {
  return (
    <>
      {seesMoney ? (
        <GroupCard>
          <ListRow
            title={
              balanceOf?.({ techId: member.userId, techName: member.name }) ??
              t("team.tech.money", { name: firstName(memberName(member)) })
            }
            line={t("team.tech.moneyLine")}
            onPress={() => router.push(`/balances/${businessId}/${member.userId}`)}
          />
        </GroupCard>
      ) : null}
      <ShareChoices {...share} onPick={tech.onPick} onStep={tech.onStep} />
    </>
  );
}

function More({ member, tech }: Pick<Props, "member" | "tech">) {
  return (
    <>
      <CopyCard phone={member.phone} address={null} />
      <Input
        label={t("team.notes")}
        hint={t("team.notes.hint")}
        placeholder={t("team.notes.placeholder")}
        value={tech.form.notes}
        maxLength={MAX_MEMBER_NOTES}
        multiline
        onChangeText={tech.onNotes}
      />
    </>
  );
}
