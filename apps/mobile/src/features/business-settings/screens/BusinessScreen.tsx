// Business settings (B476, design/v4/onboarding/phone-business-settings.png): every part of one business
// with its value. ../business.ts says what shows; this draws it.
import { Button, FormNote, GroupCard, ListRow, PageSection, space } from "@jovi/ui";
import { router } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { BackPage } from "../../shell";
import { type BusinessPageRow, type BusinessPart, businessLook } from "../business";
import { SettleUpDaySheet } from "../components/SettleUpDaySheet";
import { useBusiness } from "../hooks/use-business";

export function BusinessScreen({ businessId }: { businessId: string }) {
  const { view, reads, business, isPulled, pull, refuse, retry } = useBusiness(businessId);
  const isNewLook = useIsNewLook();
  const [isDayOpen, setIsDayOpen] = useState(false);
  const { bottom } = useSafeAreaInsets();
  const parent = { label: t("tabs.me"), href: "/me" } as const;
  if (view.kind === "refused") {
    return (
      <BackPage title={t("businessSettings.back")} parent={parent}>
        <FormNote announce>{view.text}</FormNote>
      </BackPage>
    );
  }
  const parts: readonly BusinessPart[] = isNewLook ? businessLook(view.parts, reads) : view.parts;
  // The Settle-up day row has no page: its sheet opens here, once the day is read.
  const open = ({ href }: Pick<BusinessPageRow, "href">) => {
    if (href) router.push(href);
    else if (business) setIsDayOpen(true);
    else retry();
  };
  return (
    <BackPage title={view.title} parent={parent}>
      <ScrollView
        contentContainerStyle={{ gap: space.xl, paddingBottom: bottom + space.xxl }}
        refreshControl={<RefreshControl refreshing={isPulled} onRefresh={pull} />}
      >
        {view.offline ? <FormNote announce>{view.offline}</FormNote> : null}
        {parts.map(({ title, rows }) => (
          <PageSection key={title} title={title}>
            <GroupCard>
              {rows.map((row) => (
                <ListRow
                  key={row.label}
                  title={row.label}
                  {...(row.line && { line: row.line })}
                  {...(row.value !== null && { value: row.value })}
                  onPress={() => open(row)}
                />
              ))}
            </GroupCard>
          </PageSection>
        ))}
        {view.retry ? (
          <Button variant="secondary" onPress={retry}>
            {view.retry}
          </Button>
        ) : null}
      </ScrollView>
      {isDayOpen && business ? (
        <SettleUpDaySheet
          business={business}
          onClose={(done) => {
            setIsDayOpen(false);
            if (done?.kind === "gone") refuse(done.refused);
          }}
        />
      ) : null}
    </BackPage>
  );
}
