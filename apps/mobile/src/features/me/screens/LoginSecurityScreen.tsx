import { DetailPage, FormNote, GroupCard, ListRow } from "@jovi/ui";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { backOr, ReadNote } from "../../shell";
import { YourDataCard } from "../components/YourDataCard";
import { emailChangeDraft } from "../hooks/app-email-change-draft";
import { useLoginSecurity } from "../hooks/use-login-security";
import { openLoginRow } from "../login-security";

/** "Account" on the phone (B44, behind the sheet in design/v4/v0-release/phone-delete-account.png), with
 * "Your data" below (B324). Each row opens its edit page (B278). */
export function LoginSecurityScreen() {
  const { view, retry } = useLoginSecurity();
  const insets = useSafeAreaInsets();
  return (
    <DetailPage
      title={t("me.login.title")}
      backLabel={t("tabs.me")}
      onBack={() => backOr("/me")}
      insets={insets}
    >
      {view.state === "loading" ? <ReadNote text={t("me.login.loading")} /> : null}
      {view.state === "failed" || view.state === "offline" ? (
        <ReadNote
          text={view.message}
          isError={view.state === "failed"}
          retry={{ label: view.tryAgain, onPress: retry }}
        />
      ) : null}
      {view.state === "ready" ? (
        <>
          <FormNote>{view.subtitle}</FormNote>
          <GroupCard note={view.footer}>
            {view.rows.map((row) => (
              <ListRow
                key={row.key}
                title={row.label}
                value={row.value}
                onPress={() => openLoginRow(row, { push: router.push, draft: emailChangeDraft })}
              />
            ))}
          </GroupCard>
          <YourDataCard onDelete={() => router.push("/delete-account")} />
        </>
      ) : null}
    </DetailPage>
  );
}
