// One tech, opened from Team (B624): their share, location switch and private notes with one Save, and their days off.
// ../tech.ts says what is sent; this draws it.
import { MAX_MEMBER_NOTES, type TeamMember } from "@jovi/shared";
import { GroupCard, Input, ListRow, ShareChoices, useColors } from "@jovi/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useRef, useState } from "react";
import { Switch } from "react-native";
import { t } from "../../../i18n";
import { api } from "../../auth";
import { backOr, EditPage, ReadNote } from "../../shell";
import { DaysOff } from "../components/DaysOff";
import { useDaysOffNow, useMinute, useTeamRead } from "../hooks/use-team";
import { useDaysOff, useTech } from "../hooks/use-tech";
import { inviteFactsOptions, memberName, openedMember, phoneText, teamKey } from "../team";
import { locationView, shareView } from "../tech";

type Ids = { businessId: string; userId: string };

export function TechScreen({ businessId, userId }: Ids) {
  const client = useQueryClient();
  const { canOpen, read, readAgain } = useTeamRead(businessId);
  // A save that was refused: the names go, also when a read behind still answers.
  const [isRefused, setIsRefused] = useState(false);
  const opened = openedMember(read, userId);
  const back = { label: t("team.title"), onPress: () => backOr(`/team/${businessId}`) };
  if (!canOpen || isRefused || opened.kind === "refused") {
    return <Note back={back}>{<ReadNote text={t("team.refused")} />}</Note>;
  }
  if (opened.kind !== "found") {
    const retry =
      opened.kind === "failed"
        ? { label: opened.retry, onPress: () => void readAgain() }
        : undefined;
    return (
      <Note back={back}>
        <ReadNote text={opened.text} isError={opened.kind === "failed"} retry={retry} />
      </Note>
    );
  }
  const refuse = () => {
    setIsRefused(true);
    void client.resetQueries({ queryKey: teamKey(businessId) });
  };
  return <Opened businessId={businessId} member={opened.member} back={back} onRefused={refuse} />;
}

type Back = { label: string; onPress: () => void };

const Note = ({ back, children }: { back: Back; children: ReactNode }) => (
  <EditPage back={back} title={t("team.tech.title")}>
    {children}
  </EditPage>
);

function Opened(props: {
  businessId: string;
  member: TeamMember;
  back: Back;
  onRefused: () => void;
}) {
  const { businessId, member, back, onRefused } = props;
  const facts = useQuery(inviteFactsOptions({ call: api.call, businessId, canOpen: true }));
  const defaultPercent =
    facts.data && "defaultPercent" in facts.data ? facts.data.defaultPercent : null;
  const daysOff = useDaysOffNow(businessId, useMinute());
  const edit = useDaysOff({ businessId, member, today: daysOff.today, onRefused });
  // Read when the save lands: days picked and not saved must not go with the page.
  const isAddingDays = useRef(false);
  isAddingDays.current = edit.form !== null;
  const onSaved = () => {
    if (!isAddingDays.current) back.onPress();
  };
  const tech = useTech({ businessId, member, defaultPercent, onRefused, onSaved });
  const phone = member.name === null ? "" : phoneText(member.phone);
  return (
    <EditPage
      back={back}
      title={memberName(member)}
      {...(phone && { why: phone })}
      problem={tech.failed}
      save={{
        label: t("team.tech.save"),
        isSaving: tech.isSending,
        disabled: !tech.isChanged,
        onPress: () => void tech.save(),
      }}
    >
      <ShareChoices
        {...shareView(member, tech.form, defaultPercent)}
        onPick={tech.onPick}
        onStep={tech.onStep}
      />
      <LocationSwitch view={locationView(member, tech.form)} onChange={tech.onLocation} />
      <DaysOff member={member} read={daysOff} edit={edit} />
      <Input
        label={t("team.notes")}
        hint={t("team.notes.hint")}
        placeholder={t("team.notes.placeholder")}
        value={tech.form.notes}
        maxLength={MAX_MEMBER_NOTES}
        multiline
        onChangeText={tech.onNotes}
      />
    </EditPage>
  );
}

/** Off for everyone at first; on, the tech still chooses on their phone (B802). */
function LocationSwitch({
  view,
  onChange,
}: {
  view: ReturnType<typeof locationView>;
  onChange: (isOn: boolean) => void;
}) {
  const colors = useColors();
  if (!view) return null;
  return (
    <GroupCard>
      <ListRow
        title={view.title}
        line={view.line}
        end={
          <Switch
            accessibilityLabel={view.title}
            value={view.isOn}
            onValueChange={onChange}
            trackColor={{ true: colors.status.success, false: colors.border.strong }}
          />
        }
      />
    </GroupCard>
  );
}
