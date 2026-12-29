// A page that didn't load, in the Servlex look (B937, design/v4/servlex-look/11-empty-and-error.webp): it is on us, so
// it says that nothing is lost, and what still works. No connection is not this: that is a `ReadNote`.
import { tokens } from "@jovi/shared";
import { Button, GroupCard, ListRow, NewGroups } from "@jovi/ui";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { ThingCard } from "../../brand";
import { APP_TABS, type AppTab } from "../tabs";

export function NotLoaded({
  what = t("notLoaded.page"),
  onRetry,
  tab,
}: {
  /** What the page is of: "Money", "Your jobs". */
  what?: string;
  onRetry: () => void;
  /** The tab this is, for the ways to the others; not on a page over the tabs. */
  tab?: AppTab;
}) {
  const others = tab ? APP_TABS.filter(({ id }) => id !== tab && id !== "me") : [];
  return (
    <NewGroups>
      <View style={styles.page}>
        <ThingCard
          isAnnounced
          thing="works"
          title={t("notLoaded.title")}
          body={t("notLoaded.body", { what })}
        >
          <View style={styles.buttons}>
            <View style={styles.button}>
              <Button variant="secondary" onPress={() => router.push("/help")}>
                {t("notLoaded.tellUs")}
              </Button>
            </View>
            <View style={styles.button}>
              <Button onPress={onRetry}>{t("notLoaded.retry")}</Button>
            </View>
          </View>
        </ThingCard>
        {others.length > 0 ? (
          <GroupCard title={t("notLoaded.others")}>
            {others.map(({ id, icon }) => (
              <ListRow
                key={id}
                icon={icon}
                title={t(`tabs.${id}`)}
                onPress={() => router.navigate(`/${id}`)}
              />
            ))}
          </GroupCard>
        ) : null}
      </View>
    </NewGroups>
  );
}

const styles = StyleSheet.create({
  page: { gap: tokens.space[6] },
  buttons: { flexDirection: "row", gap: tokens.space[2] },
  button: { flex: 1 },
});
