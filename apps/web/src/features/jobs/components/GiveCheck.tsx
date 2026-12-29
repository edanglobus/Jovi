// What is asked before a job goes to a tech from its row (B904, B910): its tech is on the way there, or the new one
// has another job then.
import type { Calendar } from "@jovi/shared";
import { personName, t } from "../../../i18n";
import { busyText, PanelCheck } from "../../ui";
import { anywayLabel } from "../assign";
import type { GiveableJob, GiveJob, GiveQuestion } from "../hooks/use-give-job";
import { TechBusyDialog } from "./TechBusyDialog";

export function GiveCheck<Job extends GiveableJob>({
  give: { question, onSure, onPickFree, onKeep },
  me,
  calendar,
  onPickAnother,
}: {
  give: GiveJob<Job>;
  me: string | null;
  calendar: Calendar | null;
  /** Opens the list of who can go. */
  onPickAnother: (job: Job) => void;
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
          isMine ? t("day.ownOnTheWay", { place: placeOf(job) }) : t("jobs.give.moving", words)
        }
        description={t(bodyKey(isMine, to.id === me), words)}
        main="stay"
        stay={{
          label: isMine ? t("jobs.give.keepMine") : t("jobs.give.keep", words),
          onPress: onKeep,
        }}
        go={{ label: t("jobs.give.move"), onPress: () => onSure(question) }}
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
    ? ("jobs.give.movingBodySelf" as const)
    : isToMe
      ? ("jobs.give.takeBody" as const)
      : ("jobs.give.movingBody" as const);
