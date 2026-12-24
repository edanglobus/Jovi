// Call, Text and Map of one customer, each in the phone's own app (B507).
import { type CustomerCard, callUrl, directionsUrl, smsUrl, tokens } from "@jovi/shared";
import { Button, FormNote, type IconName } from "@jovi/ui";
import { useState } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { t } from "../../../i18n";

interface Way {
  label: string;
  icon: IconName;
  url: string;
}

export function CustomerContact({ phone, lastAddress }: CustomerCard) {
  const [hasFailed, setHasFailed] = useState(false);
  const os = Platform.OS === "ios" ? "ios" : "android";
  const ways: Way[] = [
    { label: t("search.call"), icon: "phone", url: callUrl(phone) },
    { label: t("customers.text"), icon: "message", url: smsUrl(phone, "") },
    ...(lastAddress
      ? [{ label: t("customers.map"), icon: "map" as const, url: directionsUrl(lastAddress, os) }]
      : []),
  ];
  const open = (url: string) => {
    setHasFailed(false);
    Linking.openURL(url).catch(() => setHasFailed(true));
  };
  return (
    <>
      <View style={styles.ways}>
        {ways.map(({ label, icon, url }) => (
          <Button
            key={label}
            variant="secondary"
            size="md"
            icon={icon}
            onPress={() => open(url)}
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
