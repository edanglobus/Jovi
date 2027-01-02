// What a step of the invite form shows (B479, design/v4/invite-tech/web-invite.png and
// web-invite-ready.png): no head, no buttons and no width of its own, so Team's side panel and
// setup's page each draw around it.
import { INVITE_CHANNELS, INVITE_NAME_MAX } from "@jovi/shared";
import {
  DrawerActions,
  DrawerField,
  DrawerFields,
  DrawerNote,
  DrawerPeople,
  DrawerPerson,
  FieldCard,
  FormNote,
  Input,
  PhoneInput,
  Segmented,
} from "@jovi/ui/web";
import type { CSSProperties } from "react";
import { t } from "../../i18n";
import { messageText } from "./invite";
import { ShareChoices } from "./ShareChoices";
import { muted, text } from "./styles";
import type { InviteView } from "./use-invite";

const box: CSSProperties = {
  padding: "var(--space-md) var(--space-lg)",
  borderRadius: "var(--radius-md)",
  overflowWrap: "anywhere",
};
const person: CSSProperties = {
  ...box,
  paddingBlock: "var(--space-xs)",
  background: "var(--color-surface)",
};

const WAYS = INVITE_CHANNELS.map((way) => ({ value: way, label: t(`team.way.${way}`) }));

type FieldsProps = {
  invite: InviteView;
  /** `lg`: the fields of a page of their own (setup). */
  size: "md" | "lg";
};

/** The phone or the email, as the way to send it needs. */
function Contact({ invite, size }: FieldsProps) {
  const { form, errors } = invite;
  const common = { size, id: invite.ids.contact, autoComplete: "off" };
  return form.channel === "email" ? (
    <Input
      {...common}
      label={t("team.way.email")}
      type="email"
      value={form.email}
      error={errors.email}
      onChange={(event) => invite.onContact(event.target.value)}
    />
  ) : (
    <PhoneInput
      {...common}
      label={t("team.invite.phone")}
      countries={{ label: t("phone.country") }}
      value={form.phone}
      error={errors.phone}
      onValueChange={invite.onContact}
    />
  );
}

const SendBy = ({ invite }: { invite: InviteView }) => (
  <Segmented
    field
    label={t("team.invite.sendBy")}
    options={WAYS}
    value={invite.form.channel}
    onValueChange={invite.onChannel}
  />
);

/** The message as it goes out. Setup's step hides it beside its picture of the same words. */
function MessageBox({ invite }: { invite: InviteView }) {
  const message = messageText(invite, `${window.location.origin}/join…`);
  if (message === null) return null;
  return (
    <div className="invite-message" style={{ ...box, background: "var(--color-surface)" }}>
      <p style={{ ...text("subhead"), ...muted, margin: 0 }}>{t("team.invite.messageTitle")}</p>
      <p style={{ margin: 0 }}>{message}</p>
    </div>
  );
}

function NewInvite({ invite, size }: FieldsProps) {
  const { form, defaultPercent } = invite;
  return (
    <>
      <FieldCard>
        <Input
          size={size}
          id={invite.ids.name}
          label={t("team.invite.name")}
          placeholder={t("team.invite.name.placeholder")}
          autoComplete="off"
          maxLength={INVITE_NAME_MAX}
          value={form.name}
          error={invite.errors.name}
          onChange={(event) => invite.onName(event.target.value)}
        />
        <Contact invite={invite} size={size} />
      </FieldCard>
      <SendBy invite={invite} />
      <DrawerField label={t("team.invite.share")}>
        <ShareChoices
          isCard
          choice={form.share}
          // The real number first, as on the phone.
          defaultTitle={
            defaultPercent === null
              ? t("team.member.shareOf")
              : t("team.invite.shareOf", { percent: defaultPercent })
          }
          defaultLine={t("team.invite.shareSame")}
          customTitle={t("team.invite.shareOwn")}
          customLine={t("team.invite.shareOnly")}
          onPickDefault={invite.onPickDefault}
          onPickCustom={invite.onPickCustom}
          onStep={invite.onStep}
        />
      </DrawerField>
      <MessageBox invite={invite} />
    </>
  );
}

function Ready({ ready }: { ready: NonNullable<InviteView["ready"]> }) {
  return (
    <>
      <div style={person}>
        <DrawerPeople>
          <DrawerPerson name={ready.name} line={ready.line} />
        </DrawerPeople>
      </div>
      <DrawerActions items={ready.ways} />
      {ready.link === null ? null : (
        <Input
          label={t("team.ready.link")}
          value={ready.link}
          readOnly
          onFocus={(event) => event.target.select()}
        />
      )}
    </>
  );
}

export function InviteBody({
  invite,
  size = "md",
}: {
  invite: InviteView;
  size?: FieldsProps["size"];
}) {
  return (
    <DrawerFields>
      {invite.step === "form" ? <NewInvite invite={invite} size={size} /> : null}
      {invite.step === "again" ? (
        <>
          <SendBy invite={invite} />
          <FieldCard>
            <Contact invite={invite} size={size} />
          </FieldCard>
          <DrawerNote>{t("team.again.note")}</DrawerNote>
        </>
      ) : null}
      {invite.ready ? <Ready ready={invite.ready} /> : null}
      {invite.failed === null ? null : <FormNote tone="error">{invite.failed}</FormNote>}
    </DrawerFields>
  );
}
