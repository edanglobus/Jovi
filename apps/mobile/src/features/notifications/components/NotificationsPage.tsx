// The frame of the notification center and its settings (design/v4/empty-states/phone-notifications.png).
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { BackPage } from "../../shell";

const ME = { label: t("tabs.me"), href: "/me" } as const;

type Props = {
  title: string;
  /** Across from the way back. */
  end?: ReactNode;
  parent?: { label: string; href: "/me" | "/" };
  subtitle?: string | undefined;
  children: ReactNode;
};

export function NotificationsPage({ title, subtitle, end, parent = ME, children }: Props) {
  return (
    <BackPage backEnd={end} title={title} {...(subtitle && { subtitle })} parent={parent}>
      {children}
    </BackPage>
  );
}
