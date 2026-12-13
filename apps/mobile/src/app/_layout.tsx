import { colors, space } from "@jovi/ui";
import { type ErrorBoundaryProps, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Pressable, StyleSheet, Text, View } from "react-native";
// Loads and checks the config at startup, so a bad build fails at once (config.md). On
// purpose outside the ErrorBoundary: don't wrap it to "recover" from a wrong build.
import "../config";

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}

// Expo Router shows this when a screen crashes, instead of a white screen.
// Sentry (@sentry/react-native) will report the error here once it is set up (ADR 0005).
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Something went wrong</Text>
      <Text style={styles.body}>Your data is safe. Try again.</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={styles.button}>
        <Text style={styles.buttonText}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.md,
    padding: space.xxl,
    backgroundColor: colors.background,
  },
  title: { fontSize: 20, fontWeight: "600", color: colors.ink },
  body: { fontSize: 16, color: colors.inkMuted },
  button: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: space.xxl,
    borderRadius: 12,
    backgroundColor: colors.accent,
  },
  buttonText: { fontSize: 16, color: colors.surface, fontWeight: "600" },
});
