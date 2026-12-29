// An address with no page (B937, design/v4/servlex-look/11-empty-and-error.webp): an old link, or a job that is gone.
import { Button, NewGroups, PageFooter, space, TextLink } from "@jovi/ui";
import { Unmatched, useRouter } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useShellScreen } from "../../auth";
import { LostDoors } from "../../brand";
import { BackPage } from "../components/BackPage";

/** `mayFind`: this person sees jobs or customers. */
export function NotFoundScreen({ mayFind }: { mayFind: boolean }) {
  return useIsNewLook() ? <Lost mayFind={mayFind} /> : <Unmatched />;
}

function Lost({ mayFind }: { mayFind: boolean }) {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const isSignedIn = useShellScreen() === "tabs";
  // Signed out, "/" is the welcome page.
  const goHome = () => router.replace("/");
  return (
    <NewGroups>
      <BackPage
        title={t("notFound.title")}
        subtitle={t("notFound.body")}
        parent={{ label: t("tabs.today"), href: "/" }}
        footer={
          <PageFooter isFloating bottomInset={bottom}>
            <Button icon="home" onPress={goHome}>
              {t(isSignedIn ? "notFound.today" : "notFound.start")}
            </Button>
          </PageFooter>
        }
      >
        <ScrollView style={styles.scroll} contentContainerStyle={styles.page}>
          <LostDoors />
          {isSignedIn && mayFind ? (
            <View style={styles.find}>
              <TextLink onPress={() => router.replace("/find")}>{t("notFound.find")}</TextLink>
            </View>
          ) : null}
        </ScrollView>
      </BackPage>
    </NewGroups>
  );
}

const styles = StyleSheet.create({
  // Out to the edges of the phone: the doors run to them.
  scroll: { marginHorizontal: -space.lg },
  page: { gap: space.xl, paddingTop: space.md, paddingBottom: space.xl },
  find: { alignItems: "center" },
});
