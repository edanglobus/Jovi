// The customer of an open job (B772): directions, call and text, then what can be copied.
import { callUrl, smsUrl } from "@jovi/shared";
import { FormNote, HeadCard, type HeadCardAction } from "@jovi/ui";
import { useState } from "react";
import { Linking } from "react-native";
import { t } from "../../../i18n";
import { CopyCard } from "../../copy-details";
import { openDirections } from "../../map-apps";
import type { OwnerJobContact } from "../owner-job";

export function JobContact({ contact }: { contact: OwnerJobContact }) {
  const { title, phone, address, all } = contact;
  const [hasFailed, setHasFailed] = useState(false);
  // No app for the link: say so instead of failing quietly (errors.md).
  const onFail = () => setHasFailed(true);
  const open = (url: string) => {
    setHasFailed(false);
    Linking.openURL(url).catch(onFail);
  };
  const actions: HeadCardAction[] = [
    ...(address
      ? [
          {
            label: t("techJob.directions"),
            icon: "directions" as const,
            onPress: () => {
              setHasFailed(false);
              void openDirections(address, onFail);
            },
          },
        ]
      : []),
    ...(phone
      ? [
          {
            label: t("techJob.call"),
            icon: "phone" as const,
            onPress: () => open(callUrl(phone)),
          },
          {
            label: t("techJob.text"),
            icon: "message" as const,
            onPress: () => open(smsUrl(phone, "")),
          },
        ]
      : []),
  ];
  return (
    <>
      <HeadCard title={title} actions={actions} />
      {hasFailed ? <FormNote tone="error">{t("techJob.linkFailed")}</FormNote> : null}
      <CopyCard phone={phone} address={address} all={all} />
    </>
  );
}
