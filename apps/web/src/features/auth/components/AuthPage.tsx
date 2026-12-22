import { FormPage, PhonePreview } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { AppLogo } from "../../brand";
import appToday from "../assets/app-today.webp";

/**
 * The page look of log in, create account and reset (B449, design/v4/login): the form beside a phone
 * with the Today screen. A new name or icon: `design/brand/README.md`, and `assets/app-today.webp`.
 */
export function AuthPage(props: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <FormPage
      {...props}
      logo={<AppLogo />}
      aside={
        <PhonePreview title={t("auth.preview.title")} src={appToday} width={438} height={924} />
      }
    />
  );
}
