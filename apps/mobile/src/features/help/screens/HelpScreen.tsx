import {
  DisclosureRow,
  FormNote,
  GroupCard,
  IconButton,
  ListRow,
  space,
  textStyles,
  themed,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { ContactCard } from "../components/ContactCard";
import type { HelpView } from "../help";
import { useHelp } from "../hooks/use-help";

function About({
  legal,
  legalFailed,
  version,
  onLegal,
}: Pick<HelpView, "legal" | "legalFailed" | "version"> & { onLegal: (url: string) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {t("me.help.about")}
      </Text>
      <GroupCard>
        {legal.map(({ label, url }) => (
          <ListRow key={url} title={label} onPress={() => onLegal(url)} />
        ))}
        <ListRow title={t("me.help.version")} end={<Text style={styles.version}>{version}</Text>} />
      </GroupCard>
      {legalFailed ? <FormNote tone="error">{legalFailed}</FormNote> : null}
    </View>
  );
}

/** Me > Help (B328, design v0-release/phone-help). */
export function HelpScreen() {
  const styles = useStyles();
  const router = useRouter();
  const { view, setText, send, emailUs, openLegal } = useHelp();
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <View style={styles.side}>
            <IconButton
              icon="chevron-back"
              accessibilityLabel={t("common.back")}
              onPress={() => router.back()}
            />
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            {t("me.help.title")}
          </Text>
          <View style={styles.side} />
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ContactCard
            email={view.email}
            feedback={view.feedback}
            onEmail={() => void emailUs()}
            onText={setText}
            onSend={() => void send()}
          />
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {t("me.help.questions")}
            </Text>
            <GroupCard>
              {view.questions.map(({ key, question, answer }) => (
                <DisclosureRow key={key} question={question} answer={answer} />
              ))}
            </GroupCard>
          </View>
          <About
            legal={view.legal}
            legalFailed={view.legalFailed}
            version={view.version}
            onLegal={(url) => void openLegal(url)}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.legacy.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
  // The same on both sides, so the title sits in the middle.
  side: { flex: 1, flexDirection: "row" },
  title: { ...textStyles.headline, color: colors.legacy.ink },
  content: { gap: space.xl, padding: space.lg },
  section: { gap: space.sm },
  sectionTitle: { ...textStyles.subhead, color: colors.legacy.inkMuted },
  version: { ...textStyles.body, color: colors.legacy.inkMuted },
}));
