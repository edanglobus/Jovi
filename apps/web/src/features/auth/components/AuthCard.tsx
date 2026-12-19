import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { authStyles } from "./styles";

/**
 * The bare auth page: logo at the top, one centered card, no sidebar. `logoInCard`: the logo
 * heads the card instead (setup, design 154:9129).
 */
export function AuthCard({
  title,
  children,
  logoInCard = false,
}: {
  title: string;
  children: ReactNode;
  logoInCard?: boolean;
}) {
  const logo = <p style={authStyles.logo}>{t("app.name")}</p>;
  return (
    <div style={authStyles.page}>
      {logoInCard ? null : logo}
      <main style={authStyles.card}>
        {logoInCard ? logo : null}
        <h1 style={authStyles.title}>{title}</h1>
        {children}
      </main>
    </div>
  );
}
