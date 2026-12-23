import { LEGAL_PAGES } from "@jovi/shared";
import { FormPage, ScenePanel } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { AppLogo, MascotWithApp } from "../../brand";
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
 * The page look of log in, create account and reset (design/v4/bax/web-log-in.png): the form beside the
 * mascot, who waves with a hand on a phone with the Today screen. A new name, icon or mascot:
 * `design/brand/README.md`.
 */
export function AuthPage(props: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <FormPage
      {...props}
      logo={<AppLogo />}
      foot={LEGAL_PAGES.areLive ? <LegalFoot /> : undefined}
      smallPicture={<MascotWithApp />}
      aside={
        <ScenePanel title={t("auth.preview.title")}>
          <MascotWithApp />
        </ScenePanel>
      }
    />
  );
}
