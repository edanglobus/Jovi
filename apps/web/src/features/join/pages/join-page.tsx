// The page an invite link opens in a browser (B478, design/v4/invite-tech/join-page.png). It names
// the business and opens the phone app with the same token. Joining happens in the app.
// Spec: agent-os/specs/2026-12-22-2345-invite-channels
import { firstNameOf, type ReadInvitePreview } from "@jovi/shared";
import { Avatar, Button, ButtonLink, NoticeCard, NoticePage } from "@jovi/ui/web";
import { getConfig } from "../../../config";
import { t } from "../../../i18n";
import { browserTimeZone, inviteDay } from "../../ui";
import { useInvitation } from "../hooks/use-invitation";

/** In the business's zone, as the owner reads it. With no zone, the browser's (B695). */
const lastDay = ({ expiresAt, timeZone }: ReadInvitePreview) =>
  inviteDay(expiresAt, timeZone ?? browserTimeZone());

export function JoinPage() {
  const { invitation, retry } = useInvitation();
  switch (invitation.state) {
    case "live":
      return <LiveInvite invite={invitation.invite} appLink={invitation.appLink} />;
    case "loading":
      return <NoticePage note={t("join.loading")}>{null}</NoticePage>;
    case "gone":
      return (
        <NoticePage>
          <NoticeCard title={t("join.gone.title")} body={t("join.gone.body")} />
        </NoticePage>
      );
    case "limited":
    case "failed":
      return (
        <NoticePage>
          <NoticeCard
            title={t(`join.${invitation.state}.title`)}
            body={t(`join.${invitation.state}.body`)}
          >
            <Button size="xl" onClick={retry}>
              {t("join.retry")}
            </Button>
          </NoticeCard>
        </NoticePage>
      );
  }
}

function LiveInvite({ invite, appLink }: { invite: ReadInvitePreview; appLink: string }) {
  return (
    <NoticePage note={t("join.until", { date: lastDay(invite) })}>
      <NoticeCard
        mark={<Avatar name={invite.businessName} aria-hidden="true" />}
        title={t("join.title", { business: invite.businessName })}
        body={t("join.body", { name: firstNameOf(invite.invitedName) })}
        wideHint={t("join.onComputer")}
      >
        <ButtonLink href={appLink} size="xl">
          {t("join.open")}
        </ButtonLink>
      </NoticeCard>
      <GetTheApp />
    </NoticePage>
  );
}

function GetTheApp() {
  const config = getConfig();
  const stores = [
    { name: t("join.appStore"), href: config.EXPO_PUBLIC_APP_STORE_URL },
    { name: t("join.googlePlay"), href: config.EXPO_PUBLIC_PLAY_STORE_URL },
  ].flatMap(({ name, href }) => (href === undefined ? [] : [{ name, href }]));
  const hasStores = stores.length > 0;
  return (
    <NoticeCard
      heading="section"
      title={t("join.noApp")}
      steps={[
        t(hasStores ? "join.step.get" : "join.step.ask"),
        t("join.step.back"),
        t("join.step.paste"),
      ]}
    >
      {hasStores
        ? stores.map(({ name, href }) => (
            <ButtonLink
              key={name}
              href={href}
              variant="secondary"
              size="xl"
              target="_blank"
              rel="noreferrer"
            >
              {name}
            </ButtonLink>
          ))
        : null}
    </NoticeCard>
  );
}
