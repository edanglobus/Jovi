// Invite a tech, the ready link and a waiting invite in one side panel (B479,
// design/v4/invite-tech/web-invite.png, web-invite-ready.png). Typing, so it dims the page and
// stands over an open tech, who stays.
import { INVITE_DAYS } from "@jovi/shared";
import { Button, Dialog, Drawer, type DrawerAction, FormNote } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { InviteBody, type InviteView, useInvite } from "../../ui";
import { type CancelInviteView, useCancelInvite } from "../hooks/use-cancel-invite";
import type { OpenInvite, TeamInvitesView } from "../hooks/use-team-invites";

function CancelDialog({ view }: { view: CancelInviteView }) {
  const { name } = view;
  return (
    <Dialog
      role="alertdialog"
      open
      onOpenChange={(open) => {
        if (!open) view.onKeep();
      }}
      title={t("team.cancelInvite.title", { name })}
      description={t("team.cancelInvite.body", { name })}
      footer={
        <>
          <Button size="sm" variant="secondary" onClick={view.onKeep} disabled={view.busy}>
            {t("team.cancelInvite.keep")}
          </Button>
          <Button size="sm" variant="destructive" onClick={view.onConfirm} disabled={view.busy}>
            {t("team.cancelInvite")}
          </Button>
        </>
      }
    >
      {view.failed === null ? null : <FormNote tone="error">{view.failed}</FormNote>}
    </Dialog>
  );
}

/** The step's buttons, the next one last. */
function buttonsOf(form: InviteView, cancel: CancelInviteView, onClose: () => void) {
  const { label, onPress, busy } = form.main;
  if (form.isDone) {
    // Off while a resend is on its way, or leaving would hide that it failed.
    return {
      main: { label: t("team.ready.done"), onSelect: onClose, disabled: busy },
      actions: [{ label: t("team.ready.another"), onSelect: form.reset, disabled: busy }],
    };
  }
  const first: DrawerAction = form.isWaiting
    ? {
        label: t("team.cancelInvite"),
        onSelect: cancel.onAsk,
        destructive: true,
        disabled: busy,
      }
    : { label: t("team.member.cancel"), onSelect: onClose };
  return { main: { label, onSelect: onPress, disabled: busy }, actions: [first] };
}

export function InviteDrawer({ open, view }: { open: OpenInvite; view: TeamInvitesView }) {
  const { onClose, onChanged, onLost } = view;
  const form = useInvite({ ...open, onChanged, onLost });
  const cancel = useCancelInvite({ ...open, onChanged, onLost, onClose });
  return (
    <>
      <Drawer
        open
        isForm
        subject={form.step}
        title={form.title}
        facts={form.line || undefined}
        {...(form.onBack && { back: { label: t("team.ready.title"), onBack: form.onBack } })}
        closeLabel={t("ui.close")}
        startAt={form.startAt}
        returnTo={view.returnTo}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        {...buttonsOf(form, cancel, onClose)}
        footerNote={form.step === "form" ? t("team.invite.note", { days: INVITE_DAYS }) : undefined}
      >
        <InviteBody invite={form} />
      </Drawer>
      {cancel.asks ? <CancelDialog view={cancel} /> : null}
    </>
  );
}
