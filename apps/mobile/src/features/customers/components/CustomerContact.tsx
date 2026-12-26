// Call, Text and Map of one customer, each in the phone's own app (B507).
import { type CustomerCard, callUrl, smsUrl, tokens } from "@jovi/shared";
import { Button, FormNote, type IconName } from "@jovi/ui";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { openDirections } from "../../map-apps";

interface Way {
  label: string;
  icon: IconName;
  onPress: () => void;
}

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
  const ways: Way[] = [
    { label: t("search.call"), icon: "phone", onPress: () => open(callUrl(phone)) },
    { label: t("customers.text"), icon: "message", onPress: () => open(smsUrl(phone, "")) },
    ...(lastAddress
      ? [
          {
            label: t("customers.map"),
            icon: "map" as const,
            onPress: () => directions(lastAddress),
          },
        ]
      : []),
  ];
  return (
    <>
      <View style={styles.ways}>
        {ways.map(({ label, icon, onPress }) => (
          <Button
            key={label}
            variant="secondary"
            size="md"
            icon={icon}
            onPress={onPress}
            style={styles.way}
          >
            {label}
          </Button>
        ))}
      </View>
      {hasFailed ? <FormNote tone="error">{t("customers.openFailed")}</FormNote> : null}
    </>
  );
}

const styles = StyleSheet.create({
  ways: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space[2] },
  way: { flexGrow: 1 },
});
