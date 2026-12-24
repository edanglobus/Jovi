// The inbox with nothing in it (design/v4/empty-states/phone-notifications.png): what the person will hear about.
import { GroupCard, TextLink } from "@jovi/ui";
import { router } from "expo-router";
import { StyleSheet } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { CheckRow } from "../../shell";
import { hearRows } from "../hear";

export function NothingNew() {
  const rows = hearRows(useSignedIn()?.businesses ?? {});
  if (rows.length === 0) return null;
  return (
    <>
      <GroupCard title={t("notifications.hear.title")}>
        {rows.map((row) => (
          <CheckRow key={row.title} {...row} />
        ))}
      </GroupCard>
      <TextLink style={styles.choose} onPress={() => router.push("/notifications/settings")}>
        {t("notifications.hear.choose")}
      </TextLink>
    </>
  );
}

const styles = StyleSheet.create({ choose: { alignSelf: "center" } });
