import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { authStyles } from "./styles";

/** The bare auth page: logo at the top, one centered card, no sidebar. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={authStyles.page}>
      <p style={authStyles.logo}>{t("app.name")}</p>
      <main style={authStyles.card}>
        <h1 style={authStyles.title}>{title}</h1>
        {children}
      </main>
    </div>
  );
}
