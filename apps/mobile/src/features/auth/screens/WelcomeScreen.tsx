import { BlueWelcome, Button, WelcomePage } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { config } from "../../../config";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { AppLogo, MascotWithApp } from "../../brand";
import { LegalLinks } from "../components/LegalLinks";
import { LightClock } from "../components/LightClock";
import { welcomeButtons } from "../welcome";

export function WelcomeScreen() {
  return useIsNewLook() ? <BluePage /> : <OldPage />;
}

/** Design: design/v4/servlex-look/10-log-in-and-customer-pages.webp (B938) */
function BluePage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Who opens this page is mostly new, so the account comes first; Log in is there when its flag is on (B44).
  const ways = [
    { label: t("auth.logIn.createAccount"), href: "/create-account" },
    ...welcomeButtons(config).filter(({ href }) => href === "/log-in"),
  ] as const;
  return (
    <>
      <LightClock />
      <BlueWelcome
        name={t("app.name")}
        title={t("auth.welcome.title")}
        line={t("auth.welcome.body")}
        insets={insets}
        actions={ways.map(({ label, href }) => ({ label, onPress: () => router.push(href) }))}
      >
        <LegalLinks isOnBlue isInside />
      </BlueWelcome>
    </>
  );
}

/** Design: design/v4/bax/phone-welcome.png (B541, B450, B132, B44) */
function OldPage() {
  const router = useRouter();
  return (
    <WelcomePage
      logo={<AppLogo />}
      picture={<MascotWithApp />}
      title={t("auth.welcome.title")}
      subtitle={t("auth.welcome.body")}
      insets={useSafeAreaInsets()}
    >
      {/* No phone code in V0 (B132). Log in leads when the flag is on (B44). */}
      {welcomeButtons(config).map((button) => (
        <Button key={button.href} variant={button.variant} onPress={() => router.push(button.href)}>
          {button.label}
        </Button>
      ))}
      <LegalLinks />
    </WelcomePage>
  );
}
