// The open offer a notification leads to, in the new look (B1014, design/v4/servlex-look/round-10 62). The words and the
// two buttons are those of the offer on Today.
import { type OfferView, tokens } from "@jovi/shared";
import { Button, FactRows, FormNote, PageFooter } from "@jovi/ui";
import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useMySchedule } from "../../my-schedule";
import { BackPage, useBusinessName } from "../../shell";
import { busyTimes, offerFacts, zoneIn } from "../offer-look";
import { phoneZone } from "../when";
import { CardButtons } from "./TodayCard";

export function OfferPage({
  offer,
  problem,
  accepting,
  passing,
  onAccept,
  onPass,
}: {
  offer: OfferView;
  /** What the last press answered. */
  problem: string | null;
  accepting: boolean;
  passing: boolean;
  onAccept: () => void;
  onPass: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const business = useBusinessName(useSignedIn()?.userId ?? "", offer.businessId);
  const { data: schedule } = useMySchedule().schedule;
  const { rows, line } = offerFacts(offer, {
    now: new Date(),
    timeZone: zoneIn(schedule, phoneZone().timeZone)(offer),
    busy: schedule ? busyTimes(schedule, []) : null,
  });
  return (
    <BackPage
      parent={{ label: t("tabs.today"), href: "/today" }}
      title={t("offers.title", { count: 1 })}
      {...(business && { subtitle: t("offers.from", { business }) })}
      footer={
        <PageFooter bottomInset={bottom} isFloating>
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
                {t("offers.take")}
              </Button>
            }
            side={
              <Button variant="secondary" disabled={accepting} loading={passing} onPress={onPass}>
                {t("offers.cant")}
              </Button>
            }
          />
        </PageFooter>
      }
    >
      <ScrollView contentContainerStyle={styles.content}>
        <FactRows rows={rows} />
        <FormNote>{line}</FormNote>
      </ScrollView>
    </BackPage>
  );
}

const styles = StyleSheet.create({
  content: { gap: tokens.space[3], paddingBottom: tokens.space[8] },
});
