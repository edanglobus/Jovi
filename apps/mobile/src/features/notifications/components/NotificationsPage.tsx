// The frame of the notification center and its settings (design/v4/empty-states/phone-notifications.png).
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { BackPage } from "../../shell";

type Props = { title: string; subtitle?: string | undefined; children: ReactNode };

export function NotificationsPage({ title, subtitle, children }: Props) {
  return (
    <BackPage
      title={title}
      {...(subtitle && { subtitle })}
      parent={{ label: t("tabs.me"), href: "/me" }}
    >
      {children}
    </BackPage>
  );
}
