// The Me tab's rows this feature adds: the account's (B44, B354), with Help (B328) at the end.
import type { Href } from "expo-router";
import { t } from "../../i18n";

export const meLinks: { label: string; href: Href }[] = [
  { label: t("me.login.title"), href: "/login-security" },
  { label: t("notifications.title"), href: "/notifications" },
  { label: t("notifications.settingsTitle"), href: "/notifications/settings" },
  { label: t("appearance.title"), href: "/appearance" },
  { label: t("team.paste.title"), href: "/join?paste=1" },
  { label: t("me.help.title"), href: "/help" },
];
