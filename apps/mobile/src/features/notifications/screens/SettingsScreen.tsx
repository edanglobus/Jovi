// Notification settings (B74): one business at a time, the person's categories.
import { tokens } from "@jovi/shared";
import { ChoiceChips, FormNote, GroupCard, ListRow, useColors } from "@jovi/ui";
import { useState } from "react";
import { ScrollView, Switch } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { LoadNote } from "../components/LoadNote";
import { NotificationsPage } from "../components/NotificationsPage";
import { OffBanner } from "../components/OffBanner";
import { useNotificationSettings } from "../hooks/use-notification-settings";
import { businessChips, firstBusiness, settingGroups, visibleSettings } from "../settings";

export function SettingsScreen() {
  const isNewLook = useIsNewLook();
  const businesses = useSignedIn()?.businesses ?? {};
  const { bottom } = useSafeAreaInsets();
  const [picked, setPicked] = useState<string | null>(null);
  const businessId = picked ?? firstBusiness(businesses);
  const chips = businessChips(businesses).map((chip) => ({
    value: chip.businessId,
    label: chip.label,
  }));
  return (
    <NotificationsPage
      {...(isNewLook
        ? { title: t("notifications.title"), subtitle: t("notifications.settingsLine") }
        : { title: t("notifications.settingsTitle") })}
    >
      <ScrollView
        contentContainerStyle={{ gap: tokens.space[4], paddingBottom: bottom + tokens.space[6] }}
      >
        <OffBanner />
        {chips.length > 0 && businessId ? (
          <ChoiceChips
            label={t("notifications.pickBusiness")}
            choices={chips}
            picked={businessId}
            onPick={(value) => {
              if (value) setPicked(value);
            }}
          />
        ) : null}
        {businessId ? <Switches key={businessId} businessId={businessId} /> : null}
      </ScrollView>
    </NotificationsPage>
  );
}

function Switches({ businessId }: { businessId: string }) {
  const colors = useColors();
  const businesses = useSignedIn()?.businesses ?? {};
  const { query, view, settings, message, change } = useNotificationSettings(businessId);
  if (view.state !== "ready") {
    return <LoadNote state={view.state} onRetry={() => void query.refetch()} />;
  }
  return (
    <>
      {message ? <FormNote tone="error">{message}</FormNote> : null}
      {settingGroups(visibleSettings(settings, businesses, businessId)).map((group) => (
        <GroupCard key={group.group} title={group.title}>
          {group.rows.map((row) => (
            <ListRow
              key={row.category}
              title={row.title}
              {...(row.note && { line: row.note })}
              end={
                <Switch
                  accessibilityLabel={row.title}
                  value={row.on}
                  disabled={row.disabled}
                  onValueChange={(on) => void change(row.category, on)}
                  trackColor={{ true: colors.status.success, false: colors.border.strong }}
                />
              }
            />
          ))}
        </GroupCard>
      ))}
    </>
  );
}
