// A tech beside the team in the shared side panel (B245, B469, design/v4/side-panel/web-team-member.png):
// balance, today's jobs, tech share, access and erase. A job opens in the same place (`JobPanel`).
import {
  Badge,
  Button,
  Drawer,
  DrawerNote,
  DrawerRow,
  DrawerSection,
  type DrawerTabsProps,
} from "@jovi/ui/web";
import { type ReactNode, useState } from "react";
import { t } from "../../../i18n";
import { ContactLinks, phoneText, ShareChoices, text } from "../../ui";
import type { MemberView } from "../hooks/use-member";
import { firstName } from "../member";
import { EraseDialog } from "./EraseDialog";
import { type CareProps, DaysOffSection, NotesSection, TechCare } from "./TechCare";
import { BalanceSection, JobsPart, TodaySection } from "./TechFacts";
import { TurnOffDialog } from "./TurnOffDialog";

function Failed({ children }: { children: string | null }) {
  if (children === null) return null;
  return (
    <p role="alert" style={{ ...text("subhead"), margin: 0, color: "var(--color-danger)" }}>
      {children}
    </p>
  );
}

const SaveFailed = ({ view }: { view: MemberView }) => (
  <Failed>{view.failed?.kind === "save" ? view.failed.reason : null}</Failed>
);

/** Business default or a whole percent only for this tech, with − and +. */
function ShareSection({
  view,
  name,
  isNewLook = false,
}: {
  view: MemberView;
  name: string;
  isNewLook?: boolean;
}) {
  const { choice, member, defaultPercent } = view;
  return (
    <DrawerSection title={t("team.member.share")} aside={t("team.member.shareOf")}>
      {/* The room a section title leaves is small for a bordered box. */}
      <div style={{ marginBlockStart: "var(--space-md)" }}>
        <ShareChoices
          defaultTitle={t("team.member.default")}
          customTitle={t("team.member.custom", { name })}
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
      {isNewLook ? null : <SaveFailed view={view} />}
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

type TechProps = { view: MemberView; care: CareProps | null; name: string };

/** Everything one under the other: the look of today. */
function AllParts({ view, care, name }: TechProps) {
  return (
    <>
      <BalanceSection balance={view.facts.balance} name={name} settleHref={view.settleHref} />
      <TodaySection today={view.facts.today} onOpenJob={view.onOpenJob} />
      <ShareSection view={view} name={name} />
      {care ? <TechCare key={care.member.userId} {...care} /> : null}
      <AccessSection view={view} name={name} />
      <EraseSection view={view} name={name} />
    </>
  );
}

type TabItem = { value: string; label: string; content: ReactNode };

/** Only the parts this person may see (design/v4/servlex-look/22-today-colors-web.webp). */
function tabItems({ view, care, name }: TechProps): TabItem[] {
  const { today, balance } = view.facts;
  const daysOff = care?.read ? { ...care, read: care.read } : null;
  const items: (TabItem | null)[] = [
    today && {
      value: "jobs",
      label: t("team.tab.jobs"),
      content: <JobsPart today={today} onOpenJob={view.onOpenJob} />,
    },
    {
      value: "money",
      label: t("team.tab.money"),
      content: (
        <>
          <BalanceSection balance={balance} name={name} settleHref={view.settleHref} />
          <ShareSection view={view} name={name} isNewLook />
        </>
      ),
    },
    daysOff && {
      value: "daysOff",
      label: t("team.tab.daysOff"),
      content: <DaysOffSection key={daysOff.member.userId} {...daysOff} />,
    },
    {
      value: "more",
      label: t("team.tab.more"),
      content: (
        <>
          {care ? <NotesSection key={care.member.userId} {...care} /> : null}
          <AccessSection view={view} name={name} />
          <EraseSection view={view} name={name} />
        </>
      ),
    },
  ];
  return items.filter((one) => one !== null);
}

/** The new look's tabs; each tech opens on the first one. */
function useTabs(openId: string | undefined): (tech: TechProps) => DrawerTabsProps {
  const [open, setOpen] = useState<{ id: string | undefined; tab: string } | null>(null);
  if (open && open.id !== openId) setOpen(null);
  return (tech) => {
    const id = tech.view.member?.userId;
    const items = tabItems(tech);
    const shown = items.find(({ value }) => open?.id === id && value === open?.tab) ?? items[0];
    return {
      label: t("team.tabs"),
      items,
      value: shown?.value ?? "",
      onValueChange: (tab) => setOpen({ id, tab }),
    };
  };
}

type MemberDrawerProps = {
  view: MemberView;
  /** Days off and notes, with reads and saves of their own. */
  care?: CareProps | null;
  isNewLook?: boolean;
};

/** "Tech", "Owner", "Tech, turned off". */
const roleText = ({ active, roleKey, roleName }: NonNullable<MemberView["member"]>) =>
  t(active ? "team.member.roleActive" : "team.member.roleOff", {
    role: roleKey === "technician" ? t("insights.tech") : roleName,
  });

/** Under the name in the new look: who they are and how to reach them. */
const factsOf = (role: string, phone: string) => [role, phone].filter(Boolean).join(", ");

export function MemberDrawer({ view, care = null, isNewLook = false }: MemberDrawerProps) {
  const { member } = view;
  const tabsOf = useTabs(member?.userId);
  if (!member) return null;
  const name = firstName(member);
  const phone = phoneText(member.phone);
  const role = roleText(member);
  return (
    <>
      <Drawer
        open
        modal={false}
        subject={member.userId}
        isGrouped={isNewLook}
        tabs={isNewLook ? tabsOf({ view, care, name }) : undefined}
        eyebrow={
          isNewLook ? undefined : <Badge tone={member.active ? "success" : "neutral"}>{role}</Badge>
        }
        title={member.name ?? phone}
        facts={isNewLook ? factsOf(role, phone) : phone || undefined}
        links={
          member.phone ? <ContactLinks phone={member.phone} isNewLook={isNewLook} /> : undefined
        }
        closeLabel={t("ui.close")}
        returnTo={view.returnTo}
        onOpenChange={(open) => {
          if (!open) view.onClose();
        }}
        footer={view.shareChanged ? <ShareFooter view={view} /> : undefined}
        footerNote={view.shareChanged ? t("team.member.notSaved") : undefined}
      >
        {/* Save is in the footer of every tab, so why it failed is over all of them. */}
        {isNewLook ? <SaveFailed view={view} /> : <AllParts view={view} care={care} name={name} />}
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
