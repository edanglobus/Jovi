import { LEGAL_PAGES } from "@jovi/shared";
import { FormPage, PhonePreview } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { AppLogo } from "../../brand";
import appToday from "../assets/app-today.webp";
import { LegalLink } from "./LegalLink";

/** As drawn, without Help: that one needs a log in. */
function LegalFoot() {
  return (
    <>
      <LegalLink page="privacy">{t("legal.privacy")}</LegalLink>
      {t("legal.between")}
      <LegalLink page="terms">{t("legal.terms")}</LegalLink>
    </>
  );
}

/**
 * The page look of log in, create account and reset (B449, design/v4/login): the form beside a phone
 * with the Today screen. A new name or icon: `design/brand/README.md`, and `assets/app-today.webp`.
 */
export function AuthPage(props: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <FormPage
      {...props}
      logo={<AppLogo />}
      foot={LEGAL_PAGES.areLive ? <LegalFoot /> : undefined}
      aside={
        <PhonePreview title={t("auth.preview.title")} src={appToday} width={438} height={924} />
      }
    />
  );
}
