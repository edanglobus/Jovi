// My account (B324, design v0-release/web-delete-account): who I am here, read only, and my data.
import { GroupCard, ListRow } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import { useUserId } from "../../auth";
import { text } from "../../ui";
import { readMyLogin } from "../account";
import { DeleteAccountDialog } from "../components/DeleteAccountDialog";
import { SettingsHeader } from "../components/SettingsHeader";
import { YourDataCard } from "../components/YourDataCard";

function Value({ children }: { children: string }) {
  return (
    <span
      style={{ ...text("callout"), color: "var(--color-text-secondary)", overflowWrap: "anywhere" }}
    >
      {children}
    </span>
  );
}

export function AccountPage() {
  const userId = useUserId();
  const login = useQuery({ queryKey: ["settings", "login", userId], queryFn: readMyLogin });
  const [isDeleting, setDeleting] = useState(false);
  const { data } = login;
  return (
    <>
      <SettingsHeader picked="account" />
      <div
        style={{
          display: "grid",
          // Side by side from about 700 px, else one under the other.
          gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))",
          alignItems: "start",
          gap: "var(--space-xl)",
        }}
      >
        <GroupCard
          title={t("settings.tab.account")}
          note={
            login.isError
              ? t("settings.account.failed")
              : data
                ? undefined
                : t("settings.account.loading")
          }
        >
          {data ? (
            <ListRow
              isTight
              title={t("settings.account.email")}
              end={<Value>{data.email}</Value>}
            />
          ) : null}
          {data ? (
            <ListRow
              title={t("settings.account.username")}
              end={<Value>{data.username ?? t("settings.account.notSet")}</Value>}
            />
          ) : null}
        </GroupCard>
        <YourDataCard onDelete={() => setDeleting(true)} />
      </div>
      {isDeleting ? (
        <DeleteAccountDialog
          email={data?.email ?? t("settings.account.yourEmail")}
          onClose={() => setDeleting(false)}
        />
      ) : null}
    </>
  );
}
