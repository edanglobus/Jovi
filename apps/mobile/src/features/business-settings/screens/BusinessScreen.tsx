// Business settings (B476, design/v4/onboarding/phone-business-settings.png): every part of one business
// with its value. ../business.ts says what shows; this draws it.
import { Button, colors, FormNote, GroupCard, ListRow, space, TabPage, textStyles } from "@jovi/ui";
import { router } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import type { BusinessPageRow } from "../business";
import { SettleUpDaySheet } from "../components/SettleUpDaySheet";
import { useBusiness } from "../hooks/use-business";

const backToMe = () => (router.canGoBack() ? router.back() : router.replace("/me"));

export function BusinessScreen({ businessId }: { businessId: string }) {
  const { view, business, isPulled, pull, retry } = useBusiness(businessId);
  const [isDayOpen, setIsDayOpen] = useState(false);
  const { top, bottom } = useSafeAreaInsets();
  const back = { label: t("tabs.me"), onPress: backToMe };
  if (view.kind === "refused") {
    return (
      <TabPage title={t("businessSettings.back")} back={back} topInset={top}>
        <FormNote announce>{view.text}</FormNote>
      </TabPage>
    );
  }
  // The Settle-up day row has no page: its sheet opens here, once the day is read.
  const open = ({ href }: BusinessPageRow) => {
    if (href) router.push(href);
    else if (business) setIsDayOpen(true);
    else retry();
  };
  return (
    <TabPage title={view.title} back={back} topInset={top}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}
        refreshControl={<RefreshControl refreshing={isPulled} onRefresh={pull} />}
      >
        {view.offline ? <FormNote announce>{view.offline}</FormNote> : null}
        {view.parts.map(({ title, rows }) => (
          <View key={title} style={styles.part}>
            <Text accessibilityRole="header" style={styles.partTitle}>
              {title}
            </Text>
            <GroupCard>
              {rows.map((row) => (
                <ListRow
                  key={row.label}
                  title={row.label}
                  {...(row.value !== null && { value: row.value })}
                  onPress={() => open(row)}
                />
              ))}
            </GroupCard>
          </View>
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
            // No longer allowed: the page asks again and says so.
            if (done?.kind === "gone") pull();
          }}
        />
      ) : null}
    </TabPage>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.xl },
  part: { gap: space.sm },
  partTitle: { ...textStyles.subhead, color: colors.inkMuted, paddingHorizontal: space.xs },
});
