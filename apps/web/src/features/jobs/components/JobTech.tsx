// The tech who has the job in the job panel (B789), with Change for who may assign: then the list to
// move it shows in its place (WhoCanTakeIt), with Take back and a way out under it.
import type { JobDetail } from "@jovi/shared";
import { Button, DrawerPeople, DrawerPerson, DrawerSection } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { PanelCheck } from "../../ui";
import { isHeld, isUnderway, type PanelTech } from "../assign";
import type { ChooseTechView } from "../hooks/use-choose-tech";
import { useFocusWhenShown } from "../hooks/use-focus-when-shown";
import { headStatus } from "../table";
import { WhoCanTakeIt } from "./WhoCanTakeIt";

type Props = {
  job: JobDetail;
  choose: ChooseTechView | undefined;
  techs: PanelTech[];
  sending: boolean;
  /** The signed-in person, in the new look (B905). */
  me?: string | null;
};

const holderName = (job: Pick<JobDetail, "techName">) => job.techName ?? t("jobs.tech.theTech");

export function JobTech({ job, choose, techs, sending, me }: Props) {
  const move = choose?.move;
  const isChanging = Boolean(choose?.shown && move);
  const change = useFocusWhenShown(!isChanging);
  const keep = useFocusWhenShown(isChanging);
  if (choose?.shown && move) {
    return (
      <>
        <WhoCanTakeIt
          choose={choose}
          techs={techs.filter((tech) => !tech.current)}
          sending={sending}
          me={me}
        />
        <DrawerSection isBare>
          <span ref={keep}>
            <Button size="sm" variant="secondary" disabled={sending} onClick={move.onKeep}>
              {t("jobs.tech.keep", { holder: holderName(job) })}
            </Button>
          </span>{" "}
          <Button size="sm" variant="tertiary" disabled={sending} onClick={move.onTakeBack}>
            {t("jobs.tech.takeBack")}
          </Button>
        </DrawerSection>
      </>
    );
  }
  if (choose?.shown) {
    return <WhoCanTakeIt choose={choose} techs={techs} sending={sending} me={me} />;
  }
  if (!isHeld(job.status)) return null;
  return (
    <DrawerSection title={t("jobs.tech.title")}>
      <DrawerPeople>
        <DrawerPerson
          name={holderName(job)}
          line={headStatus(job).words}
          end={
            move ? (
              <span ref={change}>
                <Button size="sm" variant="secondary" onClick={move.onChange}>
                  {t("jobs.tech.change")}
                </Button>
              </span>
            ) : null
          }
        />
      </DrawerPeople>
    </DrawerSection>
  );
}

/** Asked before the job leaves someone who is on the way or there, or goes to nobody. */
export function MoveCheck({
  job,
  choose,
}: {
  job: Pick<JobDetail, "techName">;
  choose: ChooseTechView;
}) {
  const { move, list } = choose;
  if (!move?.asking) return null;
  const { techId, holder: from } = move.asking;
  const holder = holderName(job);
  const techs = list.state === "ready" ? list.free.techs : [];
  const name = techs.find((tech) => tech.id === techId)?.name ?? "";
  const words =
    techId === null
      ? {
          title: t("jobs.tech.ask.takeBack", { holder }),
          description: t("jobs.tech.ask.takeBackBody"),
          go: t("jobs.tech.ask.takeBackGo"),
        }
      : {
          title: t(from.status === "arrived" ? "jobs.tech.ask.arrived" : "jobs.tech.ask.onTheWay", {
            holder,
          }),
          description: t("jobs.tech.ask.moveBody", { name }),
          go: t("calendar.assign.moveTo", { name }),
        };
  return (
    <PanelCheck
      icon="warning"
      title={words.title}
      description={words.description}
      main={isUnderway(from.status) ? "stay" : "go"}
      stay={{ label: t("jobs.tech.keep", { holder }), onPress: move.onNo }}
      go={{ label: words.go, onPress: move.onYes, disabled: choose.sending }}
    />
  );
}
