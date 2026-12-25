// The frame of the notification center and its settings (design/v4/empty-states/phone-notifications.png).
import { TabPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { backOr } from "../../shell";

type Props = { title: string; subtitle?: string | undefined; children: ReactNode };

export function NotificationsPage({ title, subtitle, children }: Props) {
  const { top } = useSafeAreaInsets();
  return (
    <TabPage
      title={title}
      {...(subtitle && { subtitle })}
      back={{ label: t("tabs.me"), onPress: () => backOr("/me") }}
      topInset={top}
    >
      {children}
    </TabPage>
  );
}
