// The invite sheet (B480, design/v4/invite-tech/phone-invite-*.png and phone-waiting-invite.png): the
// form, one waiting invite, or the ready step. ../invite-view.ts says what shows; this draws it.
import { INVITE_NAME_MAX, type PendingInvite } from "@jovi/shared";
import {
  Button,
  Dialog,
  FormNote,
  GroupCard,
  type IconName,
  InputRow,
  ListRow,
  PhoneInput,
  Segmented,
  ShareChoices,
  SheetPage,
  space,
  TextLink,
} from "@jovi/ui";
import { StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { countryWords, t } from "../../../i18n";
import { useInvite } from "../hooks/use-invite";
import type { InviteFlow } from "../invite-flow";
import type { WayKey } from "../invite-state";
import type { InviteView } from "../invite-view";

type Props = { userId: string; businessId: string; invite: PendingInvite | null };
type PartProps = { view: InviteView; flow: InviteFlow };

export function InviteSheet(props: Props) {
  const { view, flow } = useInvite(props);
  const { bottom } = useSafeAreaInsets();
  const { title, head, line, failed, main, note, cancel } = view;
  return (
    // A key per step: each one starts at its top.
    <SheetPage
      key={view.step}
      title={title}
      {...(line && { lead: line })}
      action={{ ...head, onPress: flow.headPress }}
      bottomInset={bottom}
      footer={
        main || failed || note ? (
          <>
            {failed ? <FormNote tone="error">{failed}</FormNote> : null}
            {main ? (
              <Button
                loading={main.loading}
                loadingLabel={t("working.sending")}
                disabled={main.disabled}
                onPress={() => void flow.press()}
              >
                {main.label}
              </Button>
            ) : null}
            {note ? <FormNote align="center">{note}</FormNote> : null}
          </>
        ) : undefined
      }
    >
      <Fields view={view} flow={flow} />
      <Ways view={view} flow={flow} />
      {cancel ? (
        <>
          <TextLink
            tone="danger"
            disabled={cancel.disabled}
            onPress={flow.askCancel}
            style={styles.cancel}
          >
            {cancel.label}
          </TextLink>
          <CancelDialog dialog={cancel.dialog} flow={flow} />
        </>
      ) : null}
    </SheetPage>
  );
}

const EMAIL_FIELD = {
  keyboardType: "email-address",
  autoCapitalize: "none",
  autoCorrect: false,
  ltr: true,
} as const;

function Fields({ view, flow }: PartProps) {
  const { name, sendBy, contact, share, gets } = view;
  return (
    <>
      {name || contact ? (
        <GroupCard>
          {name ? (
            <InputRow
              icon="user"
              label={name.label}
              placeholder={t("team.invite.name.placeholder")}
              value={name.value}
              onChangeText={flow.setName}
              maxLength={INVITE_NAME_MAX}
              autoCapitalize="words"
              // Another person's name: the phone would offer the owner's own.
              autoComplete="off"
              error={name.error ?? undefined}
            />
          ) : null}
          {contact ? <Contact key={contact.kind} contact={contact} flow={flow} /> : null}
        </GroupCard>
      ) : null}
      {sendBy ? <Segmented field isRound {...sendBy} onValueChange={flow.pickChannel} /> : null}
      {share ? <ShareChoices {...share} onPick={flow.pickShare} onStep={flow.stepShare} /> : null}
      {gets ? <FormNote>{gets}</FormNote> : null}
    </>
  );
}

type ContactProps = { contact: NonNullable<InviteView["contact"]>; flow: InviteFlow };

function Contact({ contact, flow }: ContactProps) {
  const { kind, label, value, error } = contact;
  const field = { label, value, onChangeText: flow.setContact, autoComplete: "off" } as const;
  if (kind === "email") {
    return <InputRow icon="mail" {...field} {...EMAIL_FIELD} error={error ?? undefined} />;
  }
  // The placeholder is a US number; another country's code stands in the value.
  const isUs = !value.startsWith("+");
  return (
    <PhoneInput
      isRow
      {...field}
      countries={countryWords}
      {...(isUs && { placeholder: t("team.invite.phone.placeholder") })}
      {...(error && { error })}
    />
  );
}

const WAY_ICONS: Record<WayKey, IconName> = {
  text: "message",
  whatsapp: "chat",
  email: "mail",
  share: "link",
};

function Ways({ view, flow }: PartProps) {
  const { person, ways } = view;
  if (!person) return null;
  return (
    <>
      <GroupCard>
        <ListRow avatar={person.name} title={person.name} line={person.line} />
      </GroupCard>
      <GroupCard>
        {ways.map(({ key, label, disabled }) => (
          <ListRow
            key={key}
            icon={WAY_ICONS[key]}
            title={label}
            disabled={disabled}
            onPress={() => void flow.way(key)}
          />
        ))}
      </GroupCard>
    </>
  );
}

type CancelQuestion = NonNullable<InviteView["cancel"]>["dialog"];

const NO_QUESTION = {
  title: "",
  body: "",
  keep: "",
  cancel: "",
  failed: null,
  loading: false,
  isOver: false,
};

function CancelDialog({ dialog, flow }: { dialog: CancelQuestion; flow: InviteFlow }) {
  const { title, body, keep, cancel, failed, loading, isOver } = dialog ?? NO_QUESTION;
  return (
    <Dialog
      visible={dialog !== null}
      title={title}
      body={body}
      failed={failed}
      main={{ label: keep, disabled: loading, onPress: flow.keepInvite }}
      second={{
        label: cancel,
        danger: true,
        disabled: isOver,
        loading,
        onPress: () => void flow.confirmCancel(),
      }}
      onClose={flow.keepInvite}
    />
  );
}

const styles = StyleSheet.create({
  cancel: { alignSelf: "center", marginTop: space.sm },
});
