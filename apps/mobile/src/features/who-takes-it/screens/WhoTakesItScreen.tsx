// "Who should take it?" (B377, design v4 phone-assign-tech): the inside of the sheet that assigns a
// job to one tech or offers it to the free ones. The hook has the logic; this draws it.
import { Button, Dialog, FormNote, GroupCard, ListRow, SheetPage } from "@jovi/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { closeSheet, useWhoTakesIt } from "../hooks/use-who-takes-it";
import type { SendFlow } from "../send";
import type { ListView, MessageView } from "../view";

export function WhoTakesItScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { view, flow, isReading, readAgain } = useWhoTakesIt(businessId, jobId);
  const { bottom } = useSafeAreaInsets();
  if (view.kind !== "list") {
    return (
      <SheetPage title={t("whoTakesIt.title")} bottomInset={bottom}>
        <Message view={view} isReading={isReading} onReadAgain={readAgain} />
      </SheetPage>
    );
  }
  return (
    <SheetPage
      title={t("whoTakesIt.title")}
      subtitle={view.subtitle}
      note={t("whoTakesIt.note")}
      bottomInset={bottom}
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

function Techs({ view, flow }: { view: ListView; flow: SendFlow }) {
  const { rows, offer, noOffer, problem, overlap } = view;
  return (
    <>
      <GroupCard>
        {rows.map(({ id, name, line, tone, assign }) => (
          <ListRow
            key={id}
            avatar={name}
            title={name}
            line={line}
            tone={tone}
            end={
              <Button
                variant={assign.variant}
                size="sm"
                aria-label={assign.spoken}
                loading={assign.loading}
                disabled={assign.disabled}
                onPress={() => void flow.assign({ id, name })}
              >
                {assign.label}
              </Button>
            }
          />
        ))}
      </GroupCard>
      {problem ? <FormNote tone="error">{problem.text}</FormNote> : null}
      {problem?.action ? (
        <Button variant="secondary" onPress={() => void flow.tryAgain()}>
          {problem.action}
        </Button>
      ) : null}
      {offer ? (
        <Button
          loading={offer.loading}
          disabled={offer.disabled}
          onPress={() => void flow.offer(offer.techIds)}
        >
          {offer.label}
        </Button>
      ) : null}
      {noOffer ? <FormNote>{noOffer}</FormNote> : null}
      <Dialog
        visible={overlap !== null}
        title={overlap?.title ?? ""}
        body={overlap?.body ?? ""}
        main={{ label: overlap?.pickAnother ?? "", onPress: flow.pickAnother }}
        second={{ label: overlap?.anyway ?? "", onPress: () => void flow.assignAnyway() }}
        onClose={flow.pickAnother}
      />
    </>
  );
}
