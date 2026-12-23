import { LEGAL_PAGES } from "@jovi/shared";
import { FormPage, HeadlinePanel, PhonePreview } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { AppLogo, Mascot } from "../../brand";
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

/** For someone who knows the product: the mascot (design/v4/bax/web-log-in.png). */
function MascotPanel() {
  return (
    <HeadlinePanel title={t("auth.mascot.title")}>
      <Mascot pose="wave" size={620} />
    </HeadlinePanel>
  );
}

/** For someone new: what they get, a phone with the Today screen (design/v4/login). */
function ProductPanel() {
  return <PhonePreview title={t("auth.preview.title")} src={appToday} width={438} height={924} />;
}

/**
 * The page look of log in, create account and reset (B449, design/v4/login): the form, and a panel
 * beside it. A new name, icon or mascot: `design/brand/README.md`, and `assets/app-today.webp`.
 */
export function AuthPage({
  isNew,
  ...page
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  /** They don't know the product yet. */
  isNew?: boolean;
}) {
  return (
    <FormPage
      {...page}
      logo={<AppLogo />}
      foot={LEGAL_PAGES.areLive ? <LegalFoot /> : undefined}
      aside={isNew ? <ProductPanel /> : <MascotPanel />}
    />
  );
}
