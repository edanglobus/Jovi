import { tokens } from "@jovi/shared";
import { DisclosureRow, FormNote, GroupCard, ListRow, PageSection } from "@jovi/ui";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { BackPage } from "../../shell";
import { ContactCard } from "../components/ContactCard";
import { NewHelp } from "../components/NewHelp";
import type { HelpView } from "../help";
import { useHelp } from "../hooks/use-help";

function About({
  legal,
  legalFailed,
  version,
  onLegal,
}: Pick<HelpView, "legal" | "legalFailed" | "version"> & { onLegal: (url: string) => void }) {
  return (
    <PageSection title={t("me.help.about")}>
      <GroupCard>
        {legal.map(({ label, url }) => (
          <ListRow key={url} title={label} onPress={() => onLegal(url)} />
        ))}
        <ListRow title={t("me.help.version")} value={version} />
      </GroupCard>
      {legalFailed ? <FormNote tone="error">{legalFailed}</FormNote> : null}
    </PageSection>
  );
}

/** Me > Help (B328, design v0-release/phone-help). */
export function HelpScreen() {
  const isNewLook = useIsNewLook();
  const { bottom } = useSafeAreaInsets();
  const { view, setText, send, emailUs, openLegal } = useHelp();
  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <BackPage title={t("me.help.title")} parent={{ label: t("tabs.me"), href: "/me" }}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottom + tokens.space[6] }]}
          keyboardShouldPersistTaps="handled"
        >
          {isNewLook ? (
            <NewHelp
              questions={view.questions}
              email={view.email}
              feedback={view.feedback}
              onEmail={() => void emailUs()}
              onText={setText}
              onSend={() => void send()}
            />
          ) : (
            <>
              <ContactCard
                email={view.email}
                feedback={view.feedback}
                onEmail={() => void emailUs()}
                onText={setText}
                onSend={() => void send()}
              />
              <PageSection title={t("me.help.questions")}>
                <GroupCard>
                  {view.questions.map(({ key, question, answer }) => (
                    <DisclosureRow key={key} question={question} answer={answer} />
                  ))}
                </GroupCard>
              </PageSection>
            </>
          )}
          <About
            legal={view.legal}
            legalFailed={view.legalFailed}
            version={view.version}
            onLegal={(url) => void openLegal(url)}
          />
        </ScrollView>
      </BackPage>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: tokens.space[5] },
});
