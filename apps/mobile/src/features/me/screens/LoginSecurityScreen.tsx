import { DetailPage, FormNote, GroupCard, ListRow, NewGroups } from "@jovi/ui";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { ReadNote, usePageBack } from "../../shell";
import { YourDataCard } from "../components/YourDataCard";
import { emailChangeDraft } from "../hooks/app-email-change-draft";
import { useLoginSecurity } from "../hooks/use-login-security";
import { useMyName } from "../hooks/use-my-name";
import { openLoginRow } from "../login-security";

/** "Account" on the phone (B44, behind the sheet in design/v4/v0-release/phone-delete-account.png), with
 * "Your data" below (B324). Each row opens its edit page (B278). */
export function LoginSecurityScreen() {
  const { view, retry } = useLoginSecurity();
  const isNewLook = useIsNewLook();
  const name = useMyName();
  const insets = useSafeAreaInsets();
  const back = usePageBack({ label: t("tabs.me"), href: "/me" });
  const page = (
    <DetailPage
      title={t(isNewLook ? "me.account" : "me.login.title")}
      line={name ?? undefined}
      backLabel={back.label}
      onBack={back.onPress}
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
          {isNewLook ? null : <FormNote>{view.subtitle}</FormNote>}
          <GroupCard title={isNewLook ? t("me.look.howYouLogIn") : undefined} note={view.footer}>
            {view.rows.map((row) => (
              <ListRow
                key={row.key}
                title={row.label}
                {...(isNewLook ? { line: row.value } : { value: row.value })}
                onPress={() => openLoginRow(row, { push: router.push, draft: emailChangeDraft })}
              />
            ))}
          </GroupCard>
          <YourDataCard onDelete={() => router.push("/delete-account")} />
        </>
      ) : null}
    </DetailPage>
  );
  return <NewGroups isOn={isNewLook}>{page}</NewGroups>;
}
