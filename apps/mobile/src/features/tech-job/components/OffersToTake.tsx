// "Can you take these?" on Today in the new look (B900, design/v4/servlex-look/5-offers.webp), and the toast with
// Undo after an answer. With no connection a sentence stands in their place: a yes needs a live answer.
import { JobRow, OfferRail, type RailCard, StepGroup } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useOffline } from "../../auth";
import { AboveTabBar, ReadNote, UndoToast } from "../../shell";
import type { useOfferRail } from "../hooks/use-offer-rail";
import { TAKEN_MS } from "../offer-rail";
import { offerRoute } from "../routes";

type Offers = ReturnType<typeof useOfferRail>;

export function OffersToTake({ offers }: { offers: Offers }) {
  const { cards, problem, refetch, rail } = offers;
  const isOffline = useOffline();
  if (isOffline) {
    return (
      <StepGroup>
        <JobRow
          title={t("offers.offline")}
          line={t("offers.offlineLine")}
          action={{
            label: t("offers.tryAgain"),
            spoken: t("offers.tryAgain"),
            onPress: refetch,
          }}
        />
      </StepGroup>
    );
  }
  if (problem) {
    return <ReadNote text={problem.text} retry={{ label: problem.action, onPress: refetch }} />;
  }
  return (
    <OfferRail
      title={t("offers.title", { count: cards.length })}
      place={(number, count) => t("offers.place", { number, count })}
      cards={cards.map((card) => railCard(card, rail))}
    />
  );
}

function railCard(card: Offers["cards"][number], rail: Offers["rail"]): RailCard {
  const { offer, look, state, busy, problem, isHeld } = card;
  const { jobId, businessId, sentAt } = offer;
  const { takesBoth, ...words } = look;
  const button = (label: string, onPress: () => void) => ({
    label,
    spoken: t("today.buttonFor", { button: label, title: look.title }),
    onPress,
  });
  return {
    ...words,
    id: `${businessId}.${jobId}.${sentAt}`,
    problem,
    onPress: () => router.push(offerRoute(businessId, jobId)),
    no: button(t("offers.cant"), () => rail.pass(offer)),
    yes: {
      ...button(t(takesBoth ? "offers.takeBoth" : "offers.take"), () => void rail.accept(offer)),
      working: busy ? t("working.accepting") : null,
    },
    taken:
      state === "open"
        ? null
        : {
            word: t("offers.taken"),
            line: t("offers.takenLine"),
            isHeld,
            ...(state === "lost"
              ? { ok: button(t("offers.ok"), () => rail.close(offer)) }
              : { goesIn: TAKEN_MS }),
          },
    onHold: (isOn) => rail.hold(offer, isOn),
  };
}

/** Beside the page, not in its scroll. */
export function OfferToast({ rail }: Pick<Offers, "rail">) {
  const toast = rail.toast();
  return toast ? (
    <AboveTabBar>
      <UndoToast
        text={toast.text}
        isGoodNews={toast.isGoodNews === true}
        undo={toast.undo}
        onUndo={() => void rail.undo()}
      />
    </AboveTabBar>
  ) : null;
}
