// The open offers on top of a tech's Today, a card each with Pass and Accept job (B352). The answer
// stays on Today; a tap on the words opens the offer's page. Rules in ../today-offers.ts.
import { Button, FormNote } from "@jovi/ui";
import { useState } from "react";
import { t } from "../../../i18n";
import { ReadNote } from "../../shell";
import type { useTodayOffers } from "../hooks/use-today-offers";
import { CardButtons, TodayCard } from "./TodayCard";

type Offers = ReturnType<typeof useTodayOffers>;

export function OfferCards({ offers }: { offers: Offers }) {
  const { cards, line, problem, accept, pass, refetch } = offers;
  return (
    <>
      {problem ? (
        <ReadNote text={problem.text} retry={{ label: problem.action, onPress: refetch }} />
      ) : null}
      {line ? <FormNote announce>{line}</FormNote> : null}
      {cards.map((card) => (
        <OfferCard
          key={`${card.jobId}.${card.offer.sentAt}`}
          card={card}
          onAccept={() => accept(card.offer)}
          onPass={() => pass(card.offer)}
        />
      ))}
    </>
  );
}

function OfferCard({
  card,
  onAccept,
  onPass,
}: {
  card: Offers["cards"][number];
  onAccept: () => void;
  onPass: () => void;
}) {
  const { title, line, sent, href, busy, problem } = card;
  // Which of the two shows the spinner.
  const [pressed, setPressed] = useState<"accept" | "pass" | null>(null);
  const button = (kind: "accept" | "pass", press: () => void) => {
    const label = t(`techJob.${kind}`);
    return (
      <Button
        variant={kind === "accept" ? "primary" : "secondary"}
        aria-label={t("today.buttonFor", { button: label, title: `${title}, ${line}` })}
        disabled={busy && pressed !== kind}
        loading={busy && pressed === kind}
        loadingLabel={t(kind === "accept" ? "working.accepting" : "working.sending")}
        onPress={() => {
          setPressed(kind);
          press();
        }}
      >
        {label}
      </Button>
    );
  };
  return (
    <TodayCard
      label={t("techToday.newOffer")}
      tone="offer"
      end={sent}
      title={title}
      line={line}
      href={href}
    >
      {problem ? <FormNote tone="error">{problem}</FormNote> : null}
      <CardButtons sideFirst main={button("accept", onAccept)} side={button("pass", onPass)} />
    </TodayCard>
  );
}
