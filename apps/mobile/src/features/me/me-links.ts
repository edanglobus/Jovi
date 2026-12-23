// The Me tab's rows this feature adds (B44), and Help (B328).
import { t } from "../../i18n";

export const meLinks: { label: string; href: "/login-security" | "/help" }[] = [
  { label: t("me.login.title"), href: "/login-security" },
  { label: t("me.help.title"), href: "/help" },
];
