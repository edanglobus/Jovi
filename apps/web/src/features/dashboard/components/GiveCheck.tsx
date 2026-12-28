// What is asked before a job of Today goes to a tech (B904): its tech is on the way there, or the new one
// has another job then.
import type { BoardJob, Calendar } from "@jovi/shared";
import { personName, t } from "../../../i18n";
import { anywayLabel, TechBusyDialog } from "../../calendar";
import { busyText, PanelCheck } from "../../ui";
import type { GiveJob, GiveQuestion } from "../hooks/use-give-job";

export function GiveCheck({
  give: { question, onSure, onPickFree, onKeep },
  me,
  calendar,
  onPickAnother,
}: {
  give: GiveJob;
  me: string | null;
  calendar: Calendar | null;
  /** Opens the list of who can go. */
  onPickAnother: (job: BoardJob) => void;
}) {
  if (!question) return null;
  if (question.kind === "moving") {
    const { job, to } = question;
    const holder = personName(job.techName);
    const words = { holder, name: to.name };
    const isMine = job.techId === me;
    return (
      <PanelCheck
        icon="warning"
        title={
          isMine ? t("day.ownOnTheWay", { place: placeOf(job) }) : t("dashboard.day.moving", words)
        }
        description={t(bodyKey(isMine, to.id === me), words)}
        main="stay"
        stay={{
          label: isMine ? t("dashboard.day.keepMine") : t("dashboard.day.keep", words),
          onPress: onKeep,
        }}
        go={{ label: t("dashboard.day.move"), onPress: () => onSure(question) }}
      />
    );
  }
  const { job, tech, free } = question;
  const jobs = calendar?.jobs ?? [];
  return (
    <TechBusyDialog
      dialog={busyText({ tech, techs: free.techs, job: free, timeZone: free.timeZone, jobs })}
      anyway={anywayLabel(job.techId === null ? "assign" : "move", tech.name)}
      sending={false}
      onPickAnother={() => {
        onKeep();
        onPickAnother(job);
      }}
      onPickFree={(techId) => onPickFree(question, techId)}
      onAnyway={() => onSure(question)}
    />
  );
}

const placeOf = ({ customerName, jobType }: GiveQuestion["job"]) => customerName ?? jobType.name;

const bodyKey = (isMine: boolean, isToMe: boolean) =>
  isMine
    ? ("dashboard.day.movingBodySelf" as const)
    : isToMe
      ? ("dashboard.day.takeBody" as const)
      : ("dashboard.day.movingBody" as const);
