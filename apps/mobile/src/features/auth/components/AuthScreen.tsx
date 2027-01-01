import { FormPage, NewGroups } from "@jovi/ui";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { AppLogo } from "../../brand";

/** Frame of the login screens (B450, design/v4/login): back, the logo, the title, then the form. */
export function AuthScreen({
  isLineOld = false,
  subtitle,
  ...props
}: {
  title: string;
  subtitle: string;
  /** The subtitle only greets: the new look, whose title says it, leaves it out. */
  isLineOld?: boolean;
  /** A link under the subtitle, e.g. Edit. */
  subtitleEnd?: ReactNode;
  children: ReactNode;
  /** The button, and what belongs to it. */
  footer?: ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isNewLook = useIsNewLook();
  return (
    <NewGroups isOn={isNewLook}>
      <FormPage
        {...props}
        {...(!(isNewLook && isLineOld) && { subtitle })}
        logo={<AppLogo />}
        onBack={() => router.back()}
        backLabel={t("common.back")}
        insets={insets}
      />
    </NewGroups>
  );
}
