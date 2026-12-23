import { Button, WelcomePage } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { config } from "../../../config";
import { t } from "../../../i18n";
import { AppLogo, Mascot } from "../../brand";
import { LegalLinks } from "../components/LegalLinks";
import { appToday } from "../components/pictures";
import { welcomeButtons } from "../welcome";

/** Design: design/v4/bax/phone-welcome.png (B541, B450, B132, B44) */
export function WelcomeScreen() {
  const router = useRouter();
  return (
    <WelcomePage
      logo={<AppLogo />}
      picture={appToday}
      beside={<Mascot pose="wave" />}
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
