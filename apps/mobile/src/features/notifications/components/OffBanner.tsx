// "Notifications are off" (its button opens the phone's settings) or "Turn on notifications" (opens the
// explainer), from the phone's permission. Nothing when allowed or unknown.
import { Button, GroupCard, ListRow } from "@jovi/ui";
import { router } from "expo-router";
import { Linking } from "react-native";
import { t } from "../../../i18n";
import { usePhonePermission } from "../hooks/use-phone-permission";
import { bannerFor } from "../permission";

export function OffBanner() {
  const banner = bannerFor(usePhonePermission());
  if (!banner) return null;
  const { title, action } = banner;
  return (
    <GroupCard role="alert">
      {action === "openPhoneSettings" ? (
        <ListRow
          icon="bell"
          title={title}
          line={t("notifications.banner.offBody")}
          end={
            <Button variant="secondary" size="sm" onPress={() => void Linking.openSettings()}>
              {t("notifications.banner.openSettings")}
            </Button>
          }
        />
      ) : (
        <ListRow
          icon="bell"
          title={title}
          onPress={() => router.push("/notifications/permission")}
        />
      )}
    </GroupCard>
  );
}
