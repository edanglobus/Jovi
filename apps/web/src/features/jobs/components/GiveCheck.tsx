// What is asked before a job goes to a tech from its row (B904, B910): its tech is on the way or there, or
// the new one has another job then.
import type { Calendar } from "@jovi/shared";
import { personName, t } from "../../../i18n";
import { busySelfText, busyText, PanelCheck } from "../../ui";
import { anywayLabel } from "../assign";
import type { GiveableJob, GiveJob, GiveQuestion } from "../hooks/use-give-job";
import { TechBusyDialog } from "./TechBusyDialog";

export function GiveCheck<Job extends GiveableJob>({
  give: { question, onSure, onPickFree, onKeep },
  me,
  calendar,
  isOneOfMany = false,
  onKept,
  onPickAnother,
}: {
  give: GiveJob<Job>;
  me: string | null;
  calendar: Calendar | null;
  /** Asked about one of several jobs, so it says which. */
  isOneOfMany?: boolean;
  /** Its tech keeps it. */
  onKept?: (job: Job) => void;
  /** Opens the list of who can go. */
  onPickAnother: (job: Job) => void;
}) {
  if (!question) return null;
  const which = (words: string) =>
    isOneOfMany ? t("jobs.choose.which", { job: nameOf(question.job), words }) : words;
  if (question.kind === "moving") {
    const { job, to } = question;
    const holder = personName(job.techName);
    const words = { holder, name: to.name };
    const isMine = job.techId === me;
    return (
      <PanelCheck
        icon="warning"
        title={movingTitle(job, isMine)}
        description={which(t(bodyKey(isMine, to.id === me), words))}
        main="stay"
        stay={{
          label: isMine ? t("jobs.give.keepMine") : t("jobs.give.keep", words),
          onPress: () => {
            onKeep();
            onKept?.(job);
          },
        }}
        go={{ label: t("jobs.give.move"), onPress: () => onSure(question) }}
      />
    );
  }
  const { job, tech, free } = question;
  const jobs = calendar?.jobs ?? [];
  const busy = busyText({ tech, techs: free.techs, job: free, timeZone: free.timeZone, jobs });
  const isSelf = tech.id === me;
  const words = isSelf ? busySelfText(tech, free.timeZone) : busy;
  // Who works alone has nobody else to pick.
  const isAlone = isSelf && free.techs.length === 1;
  return (
    <TechBusyDialog
      dialog={{ ...busy, title: words.title, body: which(words.body) }}
      anyway={
        isSelf
          ? t("calendar.assign.takeAnyway")
          : anywayLabel(job.techId === null ? "assign" : "move", tech.name)
      }
      {...(isAlone && { stay: t("calendar.assign.notNow") })}
      sending={false}
      onPickAnother={() => {
        onKeep();
        if (!isAlone) onPickAnother(job);
      }}
      onPickFree={(techId) => onPickFree(question, techId)}
      onAnyway={() => onSure(question)}
    />
  );
}

/** "Owen Clark, Lockout". */
const nameOf = ({ customerName, jobType }: GiveQuestion["job"]) =>
  [customerName, jobType.name].filter(Boolean).join(", ");

/** Who has it, and that they are driving there or there already. */
function movingTitle(job: GiveQuestion["job"], isMine: boolean): string {
  const isThere = job.status === "arrived";
  const place = job.customerName ?? job.jobType.name;
  if (isMine) return t(isThere ? "day.ownAt" : "day.ownOnTheWay", { place });
  return t(isThere ? "jobs.tech.ask.arrived" : "jobs.give.moving", {
    holder: personName(job.techName),
  });
}

const bodyKey = (isMine: boolean, isToMe: boolean) =>
  isMine
    ? ("jobs.give.movingBodySelf" as const)
    : isToMe
      ? ("jobs.give.takeBody" as const)
      : ("jobs.give.movingBody" as const);
