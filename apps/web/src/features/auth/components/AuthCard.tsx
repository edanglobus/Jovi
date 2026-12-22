import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { authStyles } from "./styles";

/** The bare setup page: one centered card headed by the logo, no sidebar (design 154:9129). */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={authStyles.page}>
      <main style={authStyles.card}>
        <p style={authStyles.logo}>{t("app.name")}</p>
        <h1 style={authStyles.title}>{title}</h1>
        {children}
      </main>
    </div>
  );
}
