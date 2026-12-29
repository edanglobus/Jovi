import { LEGAL_PAGES } from "@jovi/shared";
import { FormPage, LogoPanel, ScenePanel } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { AppLogo, MascotWithApp } from "../../brand";
import { useIsNewLook } from "../../new-look";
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
 * mascot, who waves beside a phone with the Today screen. A new name, icon or mascot:
 * `design/brand/README.md`. The new look has the logo on blue in his place (design/v4/servlex-look 14).
 */
export function AuthPage(props: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  const isNewLook = useIsNewLook();
  return (
    <FormPage
      {...props}
      logo={<AppLogo />}
      foot={LEGAL_PAGES.areLive ? <LegalFoot /> : undefined}
      smallPicture={isNewLook ? undefined : <MascotWithApp />}
      aside={
        isNewLook ? (
          <LogoPanel title={t("auth.promise.title")} body={t("auth.promise.body")} />
        ) : (
          <ScenePanel title={t("auth.preview.title")}>
            <MascotWithApp />
          </ScenePanel>
        )
      }
    />
  );
}
