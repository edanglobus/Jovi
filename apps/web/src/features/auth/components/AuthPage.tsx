import { FormPage, Logo, PhonePreview } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import appToday from "../assets/app-today.webp";

/** The app icon, in `public/`: a picture holds its own colors, code only tokens. */
const APP_MARK = "/app-mark.svg";

/**
 * The page look of log in, create account and reset (B449, design/v4/login): the form beside a phone
 * with the Today screen. A new name or icon: `shell.logo`, `public/app-mark.svg` and `assets/app-today.webp`.
 */
export function AuthPage(props: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <FormPage
      {...props}
      logo={<Logo label={t("shell.logo")} mark={APP_MARK} />}
      aside={
        <PhonePreview title={t("auth.preview.title")} src={appToday} width={438} height={924} />
      }
    />
  );
}
