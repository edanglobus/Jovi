// "Who should take it?" (B377, design v4 phone-assign-tech): the inside of the sheet that assigns a
// job to one tech or offers it to the free ones. The hook has the logic; this draws it.
import { Button, Dialog, FormNote, GroupCard, ListRow, SheetPage } from "@jovi/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { closeSheet, useWhoTakesIt } from "../hooks/use-who-takes-it";
import type { SendFlow } from "../send";
import type { ListView, MessageView } from "../view";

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
  const { view, flow, isReading, readAgain } = useWhoTakesIt(businessId, jobId, isChange);
  const { bottom } = useSafeAreaInsets();
  if (view.kind !== "list") {
    return (
      <SheetPage
        title={t(isChange ? "whoTakesIt.changeTitle" : "whoTakesIt.title")}
        bottomInset={bottom}
      >
        <Message view={view} isReading={isReading} onReadAgain={readAgain} />
      </SheetPage>
    );
  }
  return (
    <SheetPage title={view.title} subtitle={view.subtitle} note={view.note} bottomInset={bottom}>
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
  const { rows, offer, noOffer, problem, overlap, move } = view;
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
              assign ? (
                <Button
                  variant={assign.variant}
                  size="sm"
                  aria-label={assign.spoken}
                  loading={assign.loading}
                  loadingLabel={t("working.sending")}
                  disabled={assign.disabled}
                  onPress={() =>
                    void (move ? flow.move({ id, name }, move.asks) : flow.assign({ id, name }))
                  }
                >
                  {assign.label}
                </Button>
              ) : undefined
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
          loadingLabel={t("working.sending")}
          disabled={offer.disabled}
          onPress={() => void flow.offer(offer.techIds)}
        >
          {offer.label}
        </Button>
      ) : null}
      {move ? (
        <Button
          variant="tertiary"
          loading={move.takeBack.loading}
          disabled={move.takeBack.disabled}
          onPress={flow.takeBack}
        >
          {move.takeBack.label}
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
      <Dialog
        visible={Boolean(move?.ask)}
        title={move?.ask?.title ?? ""}
        body={move?.ask?.body ?? ""}
        main={{ label: move?.ask?.keep ?? "", onPress: flow.keepTech }}
        second={{ label: move?.ask?.go ?? "", onPress: () => void flow.goOn() }}
        onClose={flow.keepTech}
      />
    </>
  );
}
