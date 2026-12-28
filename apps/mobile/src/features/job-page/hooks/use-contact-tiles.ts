// Directions, Call and Message, the big buttons of a job's page. No app for a link: `hasFailed`, and the page says so.
import { callUrl, smsUrl } from "@jovi/shared";
import type { ActionTile } from "@jovi/ui";
import { useState } from "react";
import { Linking } from "react-native";
import { t } from "../../../i18n";
import { openDirections } from "../../map-apps";

export function useContactTiles({
  phone,
  address,
}: {
  phone: string | null | undefined;
  address: string | null | undefined;
}) {
  const [hasFailed, setHasFailed] = useState(false);
  const onFail = () => setHasFailed(true);
  const open = (url: string) => {
    setHasFailed(false);
    Linking.openURL(url).catch(onFail);
  };
  const tiles: ActionTile[] = [];
  if (address) {
    tiles.push({
      label: t("techJob.directions"),
      icon: "directions",
      onPress: () => {
        setHasFailed(false);
        void openDirections(address, onFail);
      },
    });
  }
  if (phone) {
    tiles.push(
      { label: t("techJob.call"), icon: "phone", onPress: () => open(callUrl(phone)) },
      // Nothing typed: they write it, from their own phone.
      { label: t("jobPage.message"), icon: "message", onPress: () => open(smsUrl(phone, "")) },
    );
  }
  return { tiles, open, hasFailed };
}
