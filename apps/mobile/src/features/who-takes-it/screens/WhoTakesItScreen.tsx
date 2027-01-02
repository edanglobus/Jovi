// "Who should take it?" (B377, design v4 phone-assign-tech): the inside of the sheet that assigns a
// job to one tech or offers it to the free ones. The hook has the logic; this draws it.
import { Button, FormNote, SheetPage } from "@jovi/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { Techs } from "../components/Techs";
import { closeSheet, useWhoTakesIt } from "../hooks/use-who-takes-it";
import type { MessageView } from "../view";

export function WhoTakesItScreen({
  businessId,
  jobId,
  isChange = false,
}: {
  businessId: string;
  jobId: string;
  /** Opened with Change on a job a tech holds (B786). */
  isChange?: boolean;
}) {
  const { view, flow, isReading, readAgain } = useWhoTakesIt(businessId, jobId, { isChange });
  const { bottom } = useSafeAreaInsets();
  const isNewLook = useIsNewLook();
  const close = isNewLook && { close: { label: t("whoTakesIt.close"), onPress: closeSheet } };
  const waiting = isNewLook ? "whoTakesIt.whoJob" : "whoTakesIt.title";
  if (view.kind !== "list") {
    return (
      <SheetPage
        title={t(isChange ? "whoTakesIt.changeTitle" : waiting)}
        bottomInset={bottom}
        {...close}
      >
        <Message view={view} isReading={isReading} onReadAgain={readAgain} />
      </SheetPage>
    );
  }
  return (
    <SheetPage
      title={view.title}
      subtitle={view.subtitle}
      note={view.note}
      bottomInset={bottom}
      {...close}
    >
      <Techs view={view} flow={flow} />
    </SheetPage>
  );
}

function Message({
  view,
  isReading,
  onReadAgain,
}: {
  view: MessageView;
  isReading: boolean;
  onReadAgain: () => void;
}) {
  const isFailure = view.kind === "failed" || view.kind === "offline";
  return (
    <>
      {isFailure ? (
        <FormNote tone="error">{view.text}</FormNote>
      ) : (
        <FormNote announce>{view.text}</FormNote>
      )}
      {view.action ? (
        <Button
          variant="secondary"
          loading={isFailure && isReading}
          onPress={isFailure ? onReadAgain : closeSheet}
        >
          {view.action}
        </Button>
      ) : null}
    </>
  );
}
