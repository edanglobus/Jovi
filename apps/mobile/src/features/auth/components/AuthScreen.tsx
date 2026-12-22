import { FormPage, Logo } from "@jovi/ui";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { appMark } from "./pictures";

/** Frame of the login screens (B450, design/v4/login): back, the logo, the title, then the form. */
export function AuthScreen(props: {
  title: string;
  subtitle: string;
  /** A link under the subtitle, e.g. Edit. */
  subtitleEnd?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <FormPage
      {...props}
      logo={<Logo label={t("app.name").toLowerCase()} mark={appMark} />}
      onBack={() => router.back()}
      backLabel={t("common.back")}
      insets={insets}
    />
  );
}
