// The Me tab's rows this feature adds: the account's (B44, B354), then Help (B328) in a card of its own.
import type { Href } from "expo-router";
import { t } from "../../i18n";

export const meLinks: { label: string; href: Href; isAccount: boolean }[] = [
  { label: t("me.login.title"), href: "/login-security", isAccount: true },
  { label: t("notifications.title"), href: "/notifications", isAccount: true },
  { label: t("notifications.settingsTitle"), href: "/notifications/settings", isAccount: true },
  { label: t("appearance.title"), href: "/appearance", isAccount: true },
  { label: t("team.paste.title"), href: "/join?paste=1", isAccount: true },
  { label: t("me.help.title"), href: "/help", isAccount: false },
];
