// Who can take it in the job panel (B374, design/v4/side-panel/web-job.png): each tech with Assign,
// and the Tech busy check over the panel (B255).
import { Button, DrawerNote, DrawerPeople, DrawerPerson, DrawerSection } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { PanelCheck, timeText } from "../../ui";
import { busyButtons, busyText, type PanelTech } from "../assign";
import type { ChooseTechView } from "../hooks/use-choose-tech";

export function WhoCanTakeIt({
  choose,
  techs,
  sending,
}: {
  choose: ChooseTechView;
  /** The list's techs in words; empty until it is there. */
  techs: PanelTech[];
  /** An assign or a send is on its way: every Assign is off. */
  sending: boolean;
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
        <DrawerPeople>
          {techs.map((tech) => (
            <DrawerPerson
              key={tech.id}
              name={tech.name}
              line={tech.line}
              end={
                tech.current ? null : (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={t(move ? "calendar.assign.moveTo" : "jobs.who.assignTo", {
                      name: tech.name,
                    })}
                    disabled={sending}
                    onClick={() => choose.onAssign(tech.id)}
                  >
                    {t(move ? "jobs.tech.move" : "jobs.who.assign")}
                  </Button>
                )
              }
            />
          ))}
        </DrawerPeople>
      ) : null}
      {move ? <DrawerNote>{t("jobs.tech.note")}</DrawerNote> : null}
    </DrawerSection>
  );
}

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
