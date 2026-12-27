// How to reach one customer (B507), the card the job page has: each row copied by a press, and Directions, Call
// and Text in the phone's own apps.
import { type CustomerCard, callUrl, smsUrl } from "@jovi/shared";
import { FormNote, type HeadCardAction } from "@jovi/ui";
import { useState } from "react";
import { Linking } from "react-native";
import { t } from "../../../i18n";
import { CopyCard } from "../../copy-details";
import { openDirections } from "../../map-apps";

export function CustomerContact({ phone, lastAddress }: CustomerCard) {
  const [hasFailed, setHasFailed] = useState(false);
  const open = (url: string) => {
    setHasFailed(false);
    Linking.openURL(url).catch(() => setHasFailed(true));
  };
  const directions = (address: string) => {
    setHasFailed(false);
    void openDirections(address, () => setHasFailed(true));
  };
  const actions: HeadCardAction[] = [
    ...(lastAddress
      ? [
          {
            label: t("customers.directions"),
            icon: "directions" as const,
            onPress: () => directions(lastAddress),
          },
        ]
      : []),
    { label: t("search.call"), icon: "phone", onPress: () => open(callUrl(phone)) },
    { label: t("customers.text"), icon: "message", onPress: () => open(smsUrl(phone, "")) },
  ];
  return (
    <>
      <CopyCard phone={phone} address={lastAddress} actions={actions} />
      {hasFailed ? <FormNote tone="error">{t("customers.openFailed")}</FormNote> : null}
    </>
  );
}
