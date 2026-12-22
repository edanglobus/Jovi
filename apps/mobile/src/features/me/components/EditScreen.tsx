// The frame of the Login & security edit screens (B278, design L.1 to L.3): back, a large
// title and one line, the fields, one message, and the main button at the bottom.
import { LegacyButton as Button, colors, IconButton, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";

export function EditScreen({
  title,
  body,
  message,
  button,
  onSubmit,
  disabled = false,
  children,
}: {
  title: string;
  body: ReactNode;
  message: string | null;
  button: { label: string; sending: boolean };
  onSubmit: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <IconButton
            icon="chevron-back"
            accessibilityLabel={t("common.back")}
            onPress={() => router.back()}
          />
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <Text style={styles.body}>{body}</Text>
          </View>
          {children}
          {message ? (
            <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>
              {message}
            </Text>
          ) : null}
        </ScrollView>
        <View style={styles.footer}>
          <Button
            variant="accent"
            label={button.label}
            loading={button.sending}
            disabled={disabled}
            onPress={onSubmit}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: space.lg, paddingTop: space.md },
  content: { gap: space.xl, padding: space.lg },
  copy: { gap: space.sm },
  title: { ...textStyles.largeTitle, color: colors.ink },
  body: { ...textStyles.body, color: colors.inkMuted },
  error: { ...textStyles.footnote, color: colors.danger },
  footer: { padding: space.lg },
});
