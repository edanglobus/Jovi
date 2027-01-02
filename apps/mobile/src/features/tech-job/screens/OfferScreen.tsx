// Job Offer / Offer / New (design/mobile/job-offer): job type, urgency and time; never the
// address or phone before accepting (F2). Area and distance (B62): "Brooklyn · 2.4 mi · Now".
// Map and countdown wait on B82, B22.
import type { OfferView } from "@jovi/shared";
import { Button, Card, FormNote } from "@jovi/ui";
import { Redirect } from "expo-router";
import { errorMessage, t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useAppActive } from "../../shell";
import { FullPage } from "../components/FullPage";
import { Message } from "../components/Message";
import { OfferPage } from "../components/OfferPage";
import { StateView } from "../components/StateView";
import { CardButtons, CardUnder, CardWords } from "../components/TodayCard";
import { useOffer } from "../hooks/use-offer";
import { useOfferDistance } from "../hooks/use-offer-distance";
import { type OfferCard, offerCard, offerMeta, offlineText } from "../offer";
import { jobRoute } from "../routes";
import { phoneZone } from "../when";

export function OfferScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  // Draws again when the app comes to the front: after a trip the phone may be in another zone.
  useAppActive();
  const { offer, state, accept, pass, answer } = useOffer(businessId, jobId);
  const isNewLook = useIsNewLook();
  const miles = useOfferDistance(
    businessId,
    jobId,
    !isNewLook && state === "ready" && offer.data?.state === "open",
  );

  if (answer?.kind === "taken" || answer?.kind === "gone") {
    const taken = answer.kind === "taken";
    return (
      <Message
        title={taken ? t("techJob.taken") : t("techJob.gone")}
        {...(taken && { body: t("techJob.takenBody") })}
      />
    );
  }
  if (state === "gone") return <Message title={t("techJob.gone")} />;
  if (state !== "ready" || !offer.data) {
    return (
      <StateView
        state={state === "ready" ? "loading" : state}
        onRetry={() => void offer.refetch()}
      />
    );
  }

  // The tech's own zone: the business zone is not on the device yet (shape.md).
  const card = offerCard(offer.data, phoneZone(), miles);
  if (card.kind === "accepted") return <Redirect href={jobRoute(businessId, jobId)} />;
  if (card.kind === "gone") return <Message title={t("techJob.gone")} />;

  const shown: OfferView = offer.data;
  const buttons = {
    problem: problemText(answer),
    accepting: accept.isPending,
    passing: pass.isPending,
    onAccept: () => accept.mutate(shown),
    onPass: () => pass.mutate(),
  };
  return isNewLook ? (
    <OfferPage offer={shown} {...buttons} />
  ) : (
    <OpenOffer card={card} {...buttons} />
  );
}

function problemText(answer: ReturnType<typeof useOffer>["answer"]): string | null {
  const offline = offlineText(answer);
  if (offline) return t(offline);
  return answer?.kind === "failed" ? errorMessage(answer.error) : null;
}

/** The open offer card: what the tech sees before accepting, and Pass or Accept job. */
function OpenOffer({
  card,
  problem,
  accepting,
  passing,
  onAccept,
  onPass,
}: {
  card: Extract<OfferCard, { kind: "open" }>;
  problem: string | null;
  accepting: boolean;
  passing: boolean;
  onAccept: () => void;
  onPass: () => void;
}) {
  const parts = offerMeta(card, {
    miles: (miles) => t("techJob.offerMiles", { miles }),
    now: t("techJob.now"),
  });
  const meta = (card.urgent ? [t("techJob.urgent"), ...parts] : parts).join(", ");
  return (
    <FullPage at="bottom">
      <Card>
        <CardWords
          label={t("techJob.offer")}
          tone="offer"
          isHeading
          title={card.jobType}
          line={meta}
          isUrgent={card.urgent}
        />
        <CardUnder>
          <FormNote>{t("techJob.locked")}</FormNote>
          {problem ? <FormNote tone="error">{problem}</FormNote> : null}
          <CardButtons
            sideFirst
            main={
              <Button
                disabled={passing}
                loading={accepting}
                loadingLabel={t("working.accepting")}
                onPress={onAccept}
              >
                {t("techJob.accept")}
              </Button>
            }
            side={
              <Button variant="secondary" disabled={accepting} loading={passing} onPress={onPass}>
                {t("techJob.pass")}
              </Button>
            }
          />
        </CardUnder>
      </Card>
    </FullPage>
  );
}
