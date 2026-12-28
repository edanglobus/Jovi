// Who can take a job nobody has, first on its page (B902, design/v4/servlex-look 6-jobs): the first free on top, the
// person's own "I'll take it" last. What it sends and asks is the sheet's.
import { STEP_LOOK } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { t } from "../../../i18n";
import { ReadNote } from "../../shell";
import { useWhoTakesIt } from "../hooks/use-who-takes-it";
import type { MessageView } from "../view";
import { Techs } from "./Techs";

/** On a phone the job itself must stay in sight under the techs. */
const MOST = 5;

const CHANGED = new Set<string>(["taken", "closed", "gone"] satisfies MessageView["kind"][]);

/** Someone else took or closed the job: the page around this reads it again, once, or it would show no way on. */
function usePageAgain(kind: string) {
  const client = useQueryClient();
  const hasAsked = useRef(false);
  useEffect(() => {
    if (kind === "list") hasAsked.current = false;
    if (!CHANGED.has(kind) || hasAsked.current) return;
    hasAsked.current = true;
    void client.invalidateQueries();
  }, [client, kind]);
}

export function WhoCanTake({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { view, flow, readAgain } = useWhoTakesIt(businessId, jobId, { isInPage: true });
  usePageAgain(view.kind);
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
    case "gone":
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
