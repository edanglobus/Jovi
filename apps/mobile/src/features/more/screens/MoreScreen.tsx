// More (B997): a short list over the page it was opened from, so the way back of a page opened here is that page.
import { Button, GroupCard, ListRow, PersonCard, space, WhiteCard } from "@jovi/ui";
import { type Href, router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { backOr, OverPageSheet, TAB_ROUTES } from "../../shell";
import { useMoreList } from "../hooks/use-more-list";

/** A page over the bar is under this list already; any other takes the list's place. */
function open(href: Href) {
  const isOnBar = TAB_ROUTES.some((name) => href === `/${name}`);
  if (isOnBar) router.dismissTo(href);
  else router.replace(href);
}

export function MoreScreen() {
  const { name, business, groups } = useMoreList();
  return (
    <OverPageSheet
      title={t("tabs.more")}
      closeLabel={t("more.close")}
      onClose={() => backOr("/today")}
    >
      {name ? (
        <PersonCard
          name={name}
          line={business ?? undefined}
          spoken={t("more.account", { name })}
          onPress={() => open("/login-security")}
        />
      ) : null}
      {groups.map((rows) => (
        <GroupCard key={rows[0]?.label}>
          {rows.map(({ label, icon, value, href }) => (
            <ListRow
              key={label}
              title={label}
              icon={icon}
              {...(value && { value })}
              onPress={() => open(href)}
            />
          ))}
        </GroupCard>
      ))}
      <WhiteCard isOn={false}>
        <View style={styles.last}>
          <Button variant="secondary" style={styles.half} onPress={() => open("/me")}>
            {t("tabs.me")}
          </Button>
          <Button variant="secondary" style={styles.half} onPress={() => open("/help")}>
            {t("me.help.title")}
          </Button>
        </View>
      </WhiteCard>
    </OverPageSheet>
  );
}

const styles = StyleSheet.create({
  // Large text puts them under each other.
  last: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  half: { flexGrow: 1, flexBasis: 140 },
});
