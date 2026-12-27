// A tech beside the team in the shared side panel (B245, B469, design/v4/side-panel/web-team-member.png):
// balance, today's jobs, tech share, access and erase. A job opens in the same place (`JobPanel`).
import { Badge, Button, Drawer, DrawerNote, DrawerRow, DrawerSection } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { ContactLinks, phoneText, ShareChoices, text } from "../../ui";
import type { MemberView } from "../hooks/use-member";
import { firstName } from "../member";
import { EraseDialog } from "./EraseDialog";
import { BalanceSection, TodaySection } from "./TechFacts";
import { TurnOffDialog } from "./TurnOffDialog";

function Failed({ children }: { children: string | null }) {
  if (children === null) return null;
  return (
    <p role="alert" style={{ ...text("subhead"), margin: 0, color: "var(--color-danger)" }}>
      {children}
    </p>
  );
}

/** Business default or a whole percent only for this tech, with − and +. */
function ShareSection({ view, name }: { view: MemberView; name: string }) {
  const { choice, member, defaultPercent } = view;
  return (
    <DrawerSection title={t("team.member.share")} aside={t("team.member.shareOf")}>
      {/* The room a section title leaves is small for a bordered box. */}
      <div style={{ marginBlockStart: "var(--space-md)" }}>
        <ShareChoices
          name={name}
          choice={choice}
          defaultLine={
            defaultPercent === null ? null : t("team.share", { percent: defaultPercent })
          }
          customLine={t("team.member.customNote")}
          disabled={member?.active !== true}
          onPickDefault={view.onPickDefault}
          onPickCustom={view.onPickCustom}
          onStep={view.onStep}
        />
      </div>
      {/* Drawn empty too: a screen reader reads out only what changes in a line it knows. */}
      <div style={view.shareSaved ? { marginBlockStart: "var(--space-md)" } : undefined}>
        <DrawerNote role="status">{view.shareSaved ? t("team.member.saved") : null}</DrawerNote>
      </div>
      <Failed>{view.failed?.kind === "save" ? view.failed.reason : null}</Failed>
    </DrawerSection>
  );
}

/** Turned on: turn off (with the confirm). Turned off: what that means, and turn back on. */
function AccessSection({ view, name }: { view: MemberView; name: string }) {
  const isOn = view.member?.active === true;
  const canDo = view.member?.takesJobs ? "team.member.onTakesJobs" : "team.member.on";
  return (
    <DrawerSection title={t("team.member.access")}>
      <DrawerRow
        title={isOn ? t(canDo, { name }) : t("team.member.off")}
        line={t(isOn ? "team.member.onBody" : "team.member.offBody", { name })}
        end={
          <Button
            size="sm"
            variant="secondary"
            onClick={isOn ? view.onTurnOff : view.onTurnOn}
            disabled={view.busy}
          >
            {t(isOn ? "team.member.turnOff" : "team.member.turnOn")}
          </Button>
        }
      />
      <Failed>{view.failed?.kind === "on" ? view.failed.reason : null}</Failed>
    </DrawerSection>
  );
}

/** Erase personal data (design 222:11754): only for a turned off tech, owner only (B282). */
function EraseSection({ view, name }: { view: MemberView; name: string }) {
  if (!view.canErase) return null;
  return (
    <DrawerSection title={t("team.erase.title")}>
      <DrawerRow
        title={t("team.erase.sub")}
        line={t("team.erase.body", { name })}
        end={
          <Button size="sm" variant="tertiary" onClick={view.onErase} disabled={view.busy}>
            {t("team.erase.button", { name })}
          </Button>
        }
      />
    </DrawerSection>
  );
}

function ShareFooter({ view }: { view: MemberView }) {
  return (
    <>
      <Button size="sm" variant="secondary" onClick={view.onCancelShare} disabled={view.busy}>
        {t("team.member.cancel")}
      </Button>
      <Button
        size="sm"
        onClick={view.onSave}
        disabled={!view.canSave}
        loading={view.busy}
        loadingLabel={t("working.saving")}
      >
        {t("team.member.save")}
      </Button>
    </>
  );
}

/** `care`: days off and notes, with reads and saves of their own. */
export function MemberDrawer({ view, care }: { view: MemberView; care?: ReactNode }) {
  const { member } = view;
  if (!member) return null;
  const name = firstName(member);
  const phone = phoneText(member.phone);
  const status = member.active ? "team.member.roleActive" : "team.member.roleOff";
  return (
    <>
      <Drawer
        open
        modal={false}
        subject={member.userId}
        eyebrow={
          <Badge tone={member.active ? "success" : "neutral"}>
            {t(status, { role: member.roleName })}
          </Badge>
        }
        title={member.name ?? phone}
        facts={phone || undefined}
        links={member.phone ? <ContactLinks phone={member.phone} /> : undefined}
        closeLabel={t("ui.close")}
        returnTo={view.returnTo}
        onOpenChange={(open) => {
          if (!open) view.onClose();
        }}
        footer={view.shareChanged ? <ShareFooter view={view} /> : undefined}
        footerNote={view.shareChanged ? t("team.member.notSaved") : undefined}
      >
        <BalanceSection balance={view.facts.balance} name={name} settleHref={view.settleHref} />
        <TodaySection today={view.facts.today} onOpenJob={view.onOpenJob} />
        <ShareSection view={view} name={name} />
        {care}
        <AccessSection view={view} name={name} />
        <EraseSection view={view} name={name} />
      </Drawer>
      {view.confirm.open ? <TurnOffDialog view={view} name={name} /> : null}
      {view.erase.open ? (
        <EraseDialog
          name={name}
          busy={view.busy}
          failed={view.erase.failed}
          onKeep={view.onKeepData}
          onConfirm={view.onConfirmErase}
        />
      ) : null}
    </>
  );
}
