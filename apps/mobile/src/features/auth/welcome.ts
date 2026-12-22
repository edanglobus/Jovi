// Welcome's buttons (B132, B44): Log in leads when the flag is on, Create account is always there.
import { type AppConfig, welcomeWays } from "@jovi/shared";
import type { LegacyButtonVariant } from "@jovi/ui";
import { t } from "../../i18n";

export interface WelcomeButton {
  label: string;
  variant: LegacyButtonVariant;
  href: "/log-in" | "/create-account";
}

export function welcomeButtons(config: AppConfig): WelcomeButton[] {
  const ways = welcomeWays(config);
  const logIn = ways.includes("log_in");
  const buttons: WelcomeButton[] = [];
  if (logIn) buttons.push({ label: t("auth.welcome.logIn"), variant: "accent", href: "/log-in" });
  buttons.push({
    label: t("auth.welcome.createAccount"),
    variant: logIn ? "tinted" : "accent",
    href: "/create-account",
  });
  return buttons;
}
