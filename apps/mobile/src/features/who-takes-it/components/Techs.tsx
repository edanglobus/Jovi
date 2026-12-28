// The techs to pick from, with the offer to all of them and the questions before a job goes to someone busy or is taken
// from someone (B377, B786). In the sheet, and on the page of a job nobody has (B902).
import type { StepColor } from "@jovi/shared";
import { Button, Dialog, FormNote, GroupCard, ListRow } from "@jovi/ui";
import { useState } from "react";
import { t } from "../../../i18n";
import type { SendFlow } from "../send";
import { type ListView, shownRows, type TechRow } from "../view";

type Props = {
  view: ListView;
  flow: SendFlow;
  title?: string;
  titleStep?: StepColor;
  /** More rows than this wait behind "Show 3 more". */
  most?: number;
};

export function Techs({ view, flow, ...card }: Props) {
  const [isAll, setIsAll] = useState(false);
  const { offer, noOffer, problem, move } = view;
  const max = card.most ?? Number.POSITIVE_INFINITY;
  const rows = isAll ? view.rows : shownRows(view.rows, max);
  const left = view.rows.length - rows.length;
  return (
    <>
      <GroupCard title={card.title} titleStep={card.titleStep}>
        {rows.map((row) => (
          <TechListRow key={row.id} row={row} view={view} flow={flow} />
        ))}
        {left > 0 ? (
          <ListRow
            key="more"
            title={t("day.showMore", { count: left })}
            onPress={() => setIsAll(true)}
          />
        ) : null}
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
      <Questions view={view} flow={flow} />
    </>
  );
}

/** Someone busy, or a job taken from someone: they say yes first. */
function Questions({ view: { overlap, move }, flow }: { view: ListView; flow: SendFlow }) {
  return (
    <>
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

function TechListRow({ row, view, flow }: { row: TechRow; view: ListView; flow: SendFlow }) {
  const { id, name, title, line, tone, assign } = row;
  const { move } = view;
  const give = () => void (move ? flow.move({ id, name }, move.asks) : flow.assign({ id, name }));
  return (
    <ListRow
      avatar={name}
      title={title ?? name}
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
            onPress={give}
          >
            {assign.label}
          </Button>
        ) : undefined
      }
    />
  );
}
