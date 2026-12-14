import { colors, IconButton, space } from "@jovi/ui";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Image, KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { authSizes } from "./sizes";

const mark = require("../../../../assets/app-mark.png");

/** Frame of the login screens: flat background, back button and the app mark (no glow). */
export function AuthScreen({ children, back = true }: { children: ReactNode; back?: boolean }) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {back ? (
          <View style={styles.header}>
            <View style={styles.side}>
              <IconButton
                icon="chevron-back"
                accessibilityLabel={t("common.back")}
                onPress={() => router.back()}
              />
            </View>
            <Image source={mark} style={styles.markSmall} accessibilityIgnoresInvertColors />
            <View style={styles.side} />
          </View>
        ) : null}
        {children}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, paddingHorizontal: space.xxl, gap: space.xxl },
  header: { flexDirection: "row", alignItems: "center", paddingTop: space.lg },
  side: { flex: 1 },
  markSmall: {
    width: authSizes.headerMark,
    height: authSizes.headerMark,
    borderRadius: authSizes.headerMarkRadius,
  },
});
