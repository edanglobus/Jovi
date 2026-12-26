// What a step of the invite form shows (B479, design/v4/invite-tech/web-invite.png and
// web-invite-ready.png): no head, no buttons and no width of its own, so Team's side panel and
// setup's page each draw around it.
import { firstNameOf, INVITE_CHANNELS, INVITE_NAME_MAX } from "@jovi/shared";
import {
  DrawerActions,
  DrawerField,
  DrawerFields,
  DrawerNote,
  DrawerPeople,
  DrawerPerson,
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
  border: "1px solid var(--color-separator)",
};

const WAYS = INVITE_CHANNELS.map((way) => ({ value: way, label: t(`team.way.${way}`) }));

type FieldsProps = {
  invite: InviteView;
  /** `lg`: the fields of a page of their own (setup). */
  size: "md" | "lg";
};

/** How to send it, and the phone or email that way needs. */
function ContactFields({ invite, size }: FieldsProps) {
  const { form, errors } = invite;
  const byEmail = form.channel === "email";
  const common = { size, id: invite.ids.contact, autoComplete: "off" };
  return (
    <>
      <Segmented
        field
        label={t("team.invite.sendBy")}
        options={WAYS}
        value={form.channel}
        onValueChange={invite.onChannel}
      />
      {byEmail ? (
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
      )}
    </>
  );
}

/** The message as it goes out. Setup's step hides it beside its picture of the same words. */
function MessageBox({ invite }: { invite: InviteView }) {
  const message = messageText(invite, `${window.location.origin}/join…`);
  if (message === null) return null;
  return (
    <div className="invite-message" style={{ ...box, background: "var(--color-background)" }}>
      <p style={{ ...text("subhead"), ...muted, margin: 0 }}>{t("team.invite.messageTitle")}</p>
      <p style={{ margin: 0 }}>{message}</p>
    </div>
  );
}

function NewInvite({ invite, size }: FieldsProps) {
  const { form, defaultPercent } = invite;
  return (
    <>
      <Input
        size={size}
        id={invite.ids.name}
        label={t("team.invite.name")}
        autoComplete="off"
        maxLength={INVITE_NAME_MAX}
        value={form.name}
        error={invite.errors.name}
        onChange={(event) => invite.onName(event.target.value)}
      />
      <ContactFields invite={invite} size={size} />
      <DrawerField label={t("team.member.share")}>
        <ShareChoices
          name={firstNameOf(form.name) || t("team.invite.them")}
          choice={form.share}
          defaultLine={
            defaultPercent === null
              ? t("team.member.shareOf")
              : // Setup sets the two choices side by side.
                t(size === "lg" ? "team.invite.shareShort" : "team.invite.shareOf", {
                  percent: defaultPercent,
                })
          }
          customLine={t("team.invite.shareOwn")}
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
          <ContactFields invite={invite} size={size} />
          <DrawerNote>{t("team.again.note")}</DrawerNote>
        </>
      ) : null}
      {invite.ready ? <Ready ready={invite.ready} /> : null}
      {invite.failed === null ? null : <FormNote tone="error">{invite.failed}</FormNote>}
    </DrawerFields>
  );
}
