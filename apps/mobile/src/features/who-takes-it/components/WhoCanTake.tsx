// Who can take a job nobody has, first on its page (B902, design/v4/servlex-look 6-jobs): the first free on top, the
// person's own "I'll take it" last. What it sends and asks is the sheet's.
import { STEP_LOOK } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { ReadNote } from "../../shell";
import { useWhoTakesIt } from "../hooks/use-who-takes-it";
import { Techs } from "./Techs";

/** On a phone the job itself must stay in sight under the techs. */
const MOST = 5;

export function WhoCanTake({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { view, flow, readAgain } = useWhoTakesIt(businessId, jobId, { isInPage: true });
  const title = t("jobPage.whoCan");
  switch (view.kind) {
    case "list":
      return (
        <Techs
          view={view}
          flow={flow}
          title={title}
          titleStep={STEP_LOOK.needs_tech.color}
          most={MOST}
        />
      );
    case "loading":
      return <GroupCard title={title} titleStep={STEP_LOOK.needs_tech.color} note={view.text} />;
    case "none":
      return (
        <GroupCard title={title} titleStep={STEP_LOOK.needs_tech.color}>
          <ListRow title={view.text} />
        </GroupCard>
      );
    case "failed":
    case "offline":
      return (
        <ReadNote
          text={view.text}
          isError={view.kind === "failed"}
          retry={{ label: view.action ?? t("whoTakesIt.tryAgain"), onPress: readAgain }}
        />
      );
    // The page reads the job again and shows how it is now.
    default:
      return null;
  }
}
