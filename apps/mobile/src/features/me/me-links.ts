// The Me tab's rows this feature adds: the account's (B44, B354), with Help (B328) at the end.

import type { StepColor } from "@jovi/shared";
import type { IconName } from "@jovi/ui";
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

export interface MeRow {
  label: string;
  icon: IconName;
  iconColor: StepColor;
  value?: string | null;
  href: Href;
}

/** What Me may lead to, asked by the route: those features know who may open them. */
export type MeAccess = {
  hasSchedule: boolean;
  hasCustomers: boolean;
  team: { href: Href; value: string | null } | null;
};

/** Me in the new look (B935, design/v4/servlex-look/21-today-colors-phone): the work, then the person. */
export function newMeRows({ hasSchedule, hasCustomers, team }: MeAccess, look: string) {
  const work: (MeRow | false | null)[] = [
    hasSchedule && {
      label: t("mySchedule.open"),
      icon: "calendar",
      iconColor: "accepted",
      href: "/my-schedule",
    },
    hasCustomers && {
      label: t("customers.title"),
      icon: "users",
      iconColor: "accepted",
      href: "/customers",
    },
    team && { label: t("team.title"), icon: "user", iconColor: "arrived", ...team },
  ];
  const you: MeRow[] = [
    {
      label: t("me.account"),
      icon: "user",
      iconColor: "onTheWay",
      href: "/login-security",
    },
    {
      label: t("notifications.title"),
      icon: "bell",
      iconColor: "late",
      href: "/notifications/settings",
    },
    {
      label: t("me.look.appearance"),
      icon: "settings",
      iconColor: "waiting",
      value: look,
      href: "/appearance",
    },
    {
      label: t("me.look.join"),
      icon: "link",
      iconColor: "needsTech",
      href: "/join?paste=1",
    },
    { label: t("me.help.title"), icon: "message", iconColor: "accepted", href: "/help" },
  ];
  return { work: work.filter((row) => row !== false && row !== null), you };
}
