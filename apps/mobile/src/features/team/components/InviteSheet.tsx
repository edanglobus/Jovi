// The invite sheet (B480, design/v4/invite-tech/phone-invite-*.png and phone-waiting-invite.png): the
// form, one waiting invite, or the ready step. ../invite-view.ts says what shows; this draws it.
import { INVITE_NAME_MAX, type PendingInvite } from "@jovi/shared";
import {
  Button,
  colors,
  Dialog,
  FormNote,
  GroupCard,
  type IconName,
  Input,
  ListRow,
  NoteBox,
  Segmented,
  ShareChoices,
  SheetPage,
  space,
  TextLink,
  textStyles,
} from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
      action={{ ...head, onPress: flow.headPress }}
      bottomInset={bottom}
    >
      {line ? <Text style={styles.line}>{line}</Text> : null}
      <Fields view={view} flow={flow} />
      <Ways view={view} flow={flow} />
      {failed ? <FormNote tone="error">{failed}</FormNote> : null}
      {main ? (
        <Button loading={main.loading} disabled={main.disabled} onPress={() => void flow.press()}>
          {main.label}
        </Button>
      ) : null}
      {note ? <FormNote align="center">{note}</FormNote> : null}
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

const PHONE_FIELD = { keyboardType: "phone-pad", ltr: true } as const;
const EMAIL_FIELD = {
  keyboardType: "email-address",
  autoCapitalize: "none",
  autoCorrect: false,
  ltr: true,
} as const;

function Fields({ view, flow }: PartProps) {
  const { name, sendBy, contact, share, message } = view;
  return (
    <>
      {name ? (
        <Input
          label={name.label}
          value={name.value}
          onChangeText={flow.setName}
          maxLength={INVITE_NAME_MAX}
          autoCapitalize="words"
          // Another person's name: the phone would offer the owner's own.
          autoComplete="off"
          {...(name.error && { error: name.error })}
        />
      ) : null}
      {sendBy ? (
        <Segmented
          field
          label={sendBy.label}
          options={sendBy.options}
          value={sendBy.value}
          onValueChange={flow.pickChannel}
        />
      ) : null}
      {contact ? (
        <Input
          key={contact.kind}
          label={contact.label}
          value={contact.value}
          onChangeText={flow.setContact}
          autoComplete="off"
          {...(contact.kind === "email" ? EMAIL_FIELD : PHONE_FIELD)}
          {...(contact.error && { error: contact.error })}
        />
      ) : null}
      {share ? (
        <View style={styles.share}>
          <Text style={styles.label}>{share.label}</Text>
          <ShareChoices
            follow={share.follow}
            custom={share.custom}
            onPick={flow.pickShare}
            onStep={flow.stepShare}
          />
        </View>
      ) : null}
      {message ? <NoteBox title={message.title}>{message.body}</NoteBox> : null}
    </>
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

function CancelDialog({ dialog, flow }: { dialog: CancelQuestion; flow: InviteFlow }) {
  return (
    <Dialog
      visible={dialog !== null}
      title={dialog?.title ?? ""}
      body={dialog?.body ?? ""}
      failed={dialog?.failed ?? null}
      main={{
        label: dialog?.keep ?? "",
        disabled: dialog?.loading ?? false,
        onPress: flow.keepInvite,
      }}
      second={{
        label: dialog?.cancel ?? "",
        danger: true,
        disabled: dialog?.isOver ?? false,
        loading: dialog?.loading ?? false,
        onPress: () => void flow.confirmCancel(),
      }}
      onClose={flow.keepInvite}
    />
  );
}

const styles = StyleSheet.create({
  line: { ...textStyles.body, color: colors.inkMuted },
  share: { gap: space.sm },
  label: { ...textStyles.subhead, color: colors.inkMuted },
  cancel: { alignSelf: "center" },
});
