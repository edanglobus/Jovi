// Who can take it in the job panel (B374, design/v4/side-panel/web-job.png): each tech with Assign,
// and the Tech busy check over the panel (B255).
import {
  Button,
  DrawerNote,
  DrawerPeople,
  DrawerPerson,
  DrawerSection,
  TextLink,
} from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { PanelCheck, timeText } from "../../ui";
import { busyButtons, busyText, type PanelTech } from "../assign";
import type { ChooseTechView } from "../hooks/use-choose-tech";

export function WhoCanTakeIt({
  choose,
  techs,
  sending,
  me,
}: {
  choose: ChooseTechView;
  /** The list's techs in words; empty until it is there. */
  techs: PanelTech[];
  /** An assign or a send is on its way: every Assign is off. */
  sending: boolean;
  /** The signed-in person: the new look's words, with "I'll take it" for them (B905). Left out: today's. */
  me?: string | null | undefined;
}) {
  const { list, move } = choose;
  const at =
    list.state === "ready"
      ? t("jobs.who.at", { time: timeText(new Date(list.free.start), list.free.timeZone) })
      : undefined;
  return (
    <DrawerSection title={t(move ? "jobs.tech.changeTitle" : "jobs.who.title")} aside={at}>
      {list.state === "loading" ? (
        <DrawerNote role="status">{t("calendar.assign.loadingTechs")}</DrawerNote>
      ) : null}
      {list.state === "error" ? (
        <DrawerNote
          role="alert"
          action={
            <Button variant="secondary" size="sm" onClick={list.onRetry}>
              {t("calendar.assign.tryAgain")}
            </Button>
          }
        >
          {t("calendar.assign.techsError")}
        </DrawerNote>
      ) : null}
      {list.state === "ready" && techs.length === 0 ? (
        <DrawerNote>{t("jobs.who.none")}</DrawerNote>
      ) : null}
      {techs.length > 0 ? (
        <People {...{ techs, sending, me }} isMove={move != null} onAssign={choose.onAssign} />
      ) : null}
      {move ? <DrawerNote>{t("jobs.tech.note")}</DrawerNote> : null}
    </DrawerSection>
  );
}

/** Longer lists wait behind "Show 3 more", as on the phone. */
const FIRST = 5;

/** "Free first, 2 jobs today", "Free first, until 5:15 PM, 2 jobs today". */
const firstLine = (line: string) => {
  const free = `${t("calendar.assign.free")}, `;
  const rest = line.startsWith(free) ? line.slice(free.length) : line;
  // "Free" is said once.
  return `${t("jobPage.firstFree")}, ${rest.replace(/^Free /, "")}`;
};

type PeopleProps = {
  techs: PanelTech[];
  sending: boolean;
  me: string | null | undefined;
  isMove: boolean;
  onAssign: (techId: string) => void;
};

function People({ techs, me, ...rest }: PeopleProps) {
  const [isAll, setIsAll] = useState(false);
  if (me === undefined) {
    return (
      <DrawerPeople>
        {techs.map((tech) => (
          <DrawerPerson
            key={tech.id}
            name={tech.name}
            line={tech.line}
            end={assignButton(tech, rest)}
          />
        ))}
      </DrawerPeople>
    );
  }
  // The person's own row never waits behind "Show 3 more".
  const shown = isAll ? techs : techs.filter(({ id }, index) => index < FIRST || id === me);
  return (
    <>
      <DrawerPeople>
        {shown.map((tech, index) => {
          const isMe = tech.id === me;
          const [label, spoken] = isMe
            ? [t("jobPage.take"), t("jobPage.takeIt")]
            : [t("jobPage.give"), t("jobPage.giveTo", { name: tech.name })];
          return (
            <DrawerPerson
              key={tech.id}
              name={isMe ? t("jobPage.me") : tech.name}
              {...(isMe && { avatarName: tech.name })}
              line={index === 0 && tech.isFree ? firstLine(tech.line) : tech.line}
              end={giveButton(tech, label, spoken, rest)}
            />
          );
        })}
      </DrawerPeople>
      {shown.length < techs.length ? (
        <TextLink onClick={() => setIsAll(true)}>
          {t("day.showMore", { count: techs.length - shown.length })}
        </TextLink>
      ) : null}
    </>
  );
}

type Give = Pick<PeopleProps, "sending" | "isMove" | "onAssign">;

const giveButton = (
  { id, current }: PanelTech,
  label: string,
  spoken: string,
  { sending, onAssign }: Give,
) =>
  current ? null : (
    <Button
      variant="soft"
      size="sm"
      aria-label={spoken}
      disabled={sending}
      onClick={() => onAssign(id)}
    >
      {label}
    </Button>
  );

const assignButton = ({ id, name, current }: PanelTech, { sending, isMove, onAssign }: Give) =>
  current ? null : (
    <Button
      variant="secondary"
      size="sm"
      aria-label={t(isMove ? "calendar.assign.moveTo" : "jobs.who.assignTo", { name })}
      disabled={sending}
      onClick={() => onAssign(id)}
    >
      {t(isMove ? "jobs.tech.move" : "jobs.who.assign")}
    </Button>
  );

/** Tech busy (design 188:9559): pick another tech first, or assign anyway. */
export function TechBusyCheck({ choose }: { choose: ChooseTechView }) {
  const { busy, list } = choose;
  if (!busy || list.state !== "ready") return null;
  const words = busyText(busy, list.free);
  const buttons = busyButtons();
  return (
    <PanelCheck
      icon="warning"
      title={words.title}
      description={words.body}
      main="stay"
      stay={{ label: buttons.main, onPress: choose.onPickAnother }}
      go={{ label: buttons.anyway, onPress: choose.onAssignAnyway, disabled: choose.sending }}
    />
  );
}
