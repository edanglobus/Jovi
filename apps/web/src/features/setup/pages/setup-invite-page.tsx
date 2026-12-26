// `/setup/invite`, setup step 5 (B290, B472, design v4/onboarding/web-setup-5-invite). Thin: the form is
// features/ui's, as in Team (B479).
import { firstNameOf } from "@jovi/shared";
import { TextLink } from "@jovi/ui/web";
import { Navigate, useSearch } from "@tanstack/react-router";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { InviteBody } from "../../ui";
import { MessagePreview } from "../components/MessagePreview";
import { SetupPage } from "../components/SetupPage";
import { useSetupInvite } from "../hooks/use-setup-invite";
import { type SetupSearch, setupBusiness } from "../setup-steps";

function InviteStep({ businessId }: { businessId: string }) {
  const { invite, back, leave } = useSetupInvite(businessId);
  const isForm = invite.step === "form";
  const name = firstNameOf(invite.form.name) || t("setUpInvite.someone");
  return (
    <SetupPage
      step={5}
      title={t("setUpInvite.title")}
      // One line all along: a screen reader reads out only what changes in a line it knows.
      subtitle={<span role="status">{isForm ? t("setUpInvite.subtitle") : invite.line}</span>}
      previewTitle={t("setUpInvite.preview", { name })}
      preview={<MessagePreview invite={invite} />}
      busy={invite.main.busy}
      mainLabel={invite.isDone ? t("setUp.continue") : invite.main.label}
      onContinue={invite.isDone ? leave : invite.main.onPress}
      other={isForm ? { label: t("setUpInvite.skip"), onPress: leave } : undefined}
      onBack={isForm ? back : undefined}
    >
      {invite.onBack ? (
        <TextLink align="start" icon="chevron-back" onClick={invite.onBack}>
          {t("team.ready.title")}
        </TextLink>
      ) : null}
      <div className="setup-invite">
        <InviteBody invite={invite} size="lg" />
      </div>
    </SetupPage>
  );
}

export function SetupInvitePage() {
  const wanted = (useSearch({ strict: false }) as SetupSearch).businessId;
  // Display only: the API checks every call.
  const businessId = setupBusiness(useBusinesses(), wanted, "team.manage");
  // No business to invite into: nothing to do here.
  if (businessId === null) return <Navigate to="/" replace />;
  return <InviteStep key={businessId} businessId={businessId} />;
}
