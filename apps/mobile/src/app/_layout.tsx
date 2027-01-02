import "@jovi/ui/styles.css";
import {
  NewGroups,
  PressArea,
  QuestionsBelow,
  StartPage,
  space,
  themed,
  useColors,
  useLook,
} from "@jovi/ui";
import { type ErrorBoundaryProps, Stack, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Platform, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
// Loads and checks the config at startup, so a bad build fails at once (config.md). On
// purpose outside the ErrorBoundary: don't wrap it to "recover" from a wrong build.
import "../config";
import {
  isAlwaysLight,
  useIsLightClock,
  useIsNewLook,
  useLookOnPhone,
} from "../features/appearance";
import { useShellScreen } from "../features/auth";
import { AppLogo, Mascot } from "../features/brand";
// Its wipes of saved drafts must be there at app start, before New job is opened.
import "../features/new-job";
import { useOfferPresses, usePushTaps } from "../features/notifications";
import {
  fullSheetOptions,
  lockedSheetOptions,
  overPageOptions,
  QueryProvider,
  sheetOptions,
} from "../features/shell";
import { useOpenOffer } from "../features/tech-job";
import { t } from "../i18n";

// Signed out: only the sign-in screens exist. Signed in: only the tabs. A guard that turns off
// sends the person to `index`, which picks the right side.
export default function RootLayout() {
  const screen = useShellScreen();
  useOfferPresses(useOpenOffer(screen === "tabs"));
  usePushTaps(screen === "tabs");
  useLookOnPhone(isAlwaysLight({ path: usePathname(), screen }));
  // No drag to close: it would drop the typed amount and parts. Cancel does.
  const isNewLook = useIsNewLook();
  const insets = useSafeAreaInsets();
  // The same for the other questions over a page: fix the amount, give a job back.
  const closeOptions = isNewLook ? overPageOptions : lockedSheetOptions(Platform.OS);
  const { bg } = useColors();
  const look = useLook();
  const clock = useIsLightClock() || look === "dark" ? "light" : "dark";
  // The same picture as the start screen in app.json, so nothing jumps while the session loads.
  // The phone's start screen is always light; in Dark this page is already dark.
  if (screen === "loading") {
    return (
      <StartPage
        picture={<Mascot pose="wave" size="start" />}
        logo={<AppLogo />}
        line={t("app.starting")}
      />
    );
  }
  return (
    <QueryProvider>
      <QuestionsBelow isOn={isNewLook} insets={insets} closeLabel={t("common.close")}>
        <StatusBar style={clock} />
        {/* The color behind a page while it slides in. */}
        <NewGroups isOn={isNewLook}>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: bg.page },
              // An iPhone takes it from here, for all pages under this stack too (app.json).
              ...(Platform.OS === "ios" && { statusBarStyle: clock }),
            }}
          >
            <Stack.Screen name="index" />
            {/* A join link opens it signed in or out (B38). */}
            <Stack.Screen name="join" />
            <Stack.Protected guard={screen === "welcome"}>
              <Stack.Screen name="(auth)" />
            </Stack.Protected>
            <Stack.Protected guard={screen === "tabs"}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="set-up" />
              <Stack.Screen name="new-job" options={fullSheetOptions(Platform.OS)} />
              <Stack.Screen name="add-job" options={fullSheetOptions(Platform.OS)} />
              <Stack.Screen name="who-takes-it/[jobId]" options={sheetOptions([0.6, 1])} />
              <Stack.Screen name="offer/[jobId]" />
              <Stack.Screen name="job/[jobId]" />
              <Stack.Screen name="close/[jobId]" options={closeOptions} />
              <Stack.Screen name="hand-back/[jobId]" options={isNewLook ? overPageOptions : {}} />
              <Stack.Screen name="owner-job/[jobId]" />
              <Stack.Screen name="owner-job/edit/[jobId]" />
              <Stack.Screen name="owner-job/close/[jobId]" options={closeOptions} />
              <Stack.Screen name="estimate/[jobId]" />
              <Stack.Screen name="invoice/[jobId]" />
              <Stack.Screen name="past-job/[jobId]" />
              <Stack.Screen name="past-job/fix/[jobId]" options={closeOptions} />
              <Stack.Screen name="calendar" />
              <Stack.Screen name="choose-jobs" />
              <Stack.Screen name="find" />
              <Stack.Screen name="insights/index" />
              <Stack.Screen name="insights/techs/[techId]" />
              <Stack.Screen name="insights/parts/[part]" />
              <Stack.Screen name="insights/customers" />
              <Stack.Screen name="insights/call-again" />
              <Stack.Screen name="my-month" />
              <Stack.Screen name="my-week" />
              <Stack.Screen name="history/index" />
              <Stack.Screen name="history/[month]" />
              <Stack.Screen name="balances/[businessId]/[techId]" />
              <Stack.Screen name="jobs-to-settle/[businessId]" />
              <Stack.Screen
                name="question-line/[jobId]"
                options={isNewLook ? overPageOptions : {}}
              />
              <Stack.Screen name="my-schedule" />
              <Stack.Screen name="notifications" />
              <Stack.Screen name="customers/index" />
              <Stack.Screen name="customers/[customerId]" />
              <Stack.Screen
                name="customers/edit/[customerId]"
                options={fullSheetOptions(Platform.OS)}
              />
              <Stack.Screen name="login-security" />
              <Stack.Screen name="help" />
              <Stack.Screen name="appearance" />
              <Stack.Screen name="business/[businessId]/index" />
              <Stack.Screen name="business/[businessId]/[part]" />
              <Stack.Screen name="job-types/[businessId]" />
              <Stack.Screen name="team/[businessId]" />
              <Stack.Screen name="team/tech/[userId]" />
              <Stack.Screen
                name="team/invite/[businessId]"
                options={fullSheetOptions(Platform.OS)}
              />
              <Stack.Screen name="change-password" />
              <Stack.Screen name="change-username" />
              <Stack.Screen name="change-email" />
              <Stack.Screen name="change-email-code" />
              <Stack.Screen name="delete-account" options={{ presentation: "modal" }} />
            </Stack.Protected>
          </Stack>
        </NewGroups>
      </QuestionsBelow>
    </QueryProvider>
  );
}

// Expo Router shows this when a screen crashes, instead of a white screen.
// Sentry (@sentry/react-native) will report the error here once it is set up (ADR 0005).
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  const styles = useStyles();
  return (
    <View style={styles.screen}>
      <AppLogo collapsed size={64} />
      <Text style={styles.title}>{t("app.crash.title")}</Text>
      <Text style={styles.body}>{t("app.crash.body")}</Text>
      <PressArea accessibilityRole="button" onPress={retry} style={styles.button}>
        <Text style={styles.buttonText}>{t("app.crash.retry")}</Text>
      </PressArea>
    </View>
  );
}

const useStyles = themed((colors) => ({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.md,
    padding: space.xxl,
    backgroundColor: colors.legacy.background,
  },
  title: { fontSize: 20, fontWeight: "600", color: colors.legacy.ink },
  body: { fontSize: 16, color: colors.legacy.inkMuted },
  button: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: space.xxl,
    borderRadius: 12,
    backgroundColor: colors.action.primary,
  },
  buttonText: { fontSize: 16, color: colors.text.onAction, fontWeight: "600" },
}));
