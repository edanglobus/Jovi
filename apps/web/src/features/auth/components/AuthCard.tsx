import type { ReactNode } from "react";
import { AppLogo } from "../../brand";
import { authStyles } from "./styles";

/** The bare setup page: one centered card headed by the logo, no sidebar (design 154:9129). */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={authStyles.page}>
      <main style={authStyles.card}>
        <AppLogo />
        <h1 style={authStyles.title}>{title}</h1>
        {children}
      </main>
    </div>
  );
}
