// Join sheet (design 102:2947): "Join {business}?", Role Tech, "Already in" when the person has
// other businesses, Join this business and Not now. No inviter name or share (#539). Words come
// from ../join-invite.ts; the join from ../hooks/use-join-invite.ts.
import { tokens } from "@jovi/shared";
import { Button, FormNote, GroupCard, ListRow, PhoneInput, SheetPage } from "@jovi/ui";
import { Modal, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { countryWords, t } from "../../../i18n";
import { ReadNote } from "../../shell";
import { useInvitation, useJoinSheet } from "../hooks/use-join-invite";
import { invitationKey, inviteTokens, notNow } from "../join-invite";

type JoinProps = {
  token: string;
  /** joined (go to Today) or closed. */
  onClose: (joined: boolean) => void;
};

/** The page of an opened link: it fills the screen. */
export function JoinPage({ token, onClose }: JoinProps) {
  const { top } = useSafeAreaInsets();
  return <Join {...{ token, onClose }} topInset={top} />;
}

/** The same over Today, for an invite kept through log in. */
export function JoinSheet({ token, onClose }: JoinProps) {
  const close = () => {
    notNow(inviteTokens);
    onClose(false);
  };
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <Join {...{ token, onClose }} topInset={0} />
    </Modal>
  );
}

/** Reads the invite, then asks. */
function Join({ token, onClose, topInset }: JoinProps & { topInset: number }) {
  const { load, view, retry } = useInvitation(token);
  const { bottom } = useSafeAreaInsets();
  const close = () => {
    notNow(inviteTokens);
    onClose(false);
  };
  if (load.status === "loaded") {
    return (
      <Loaded
        key={invitationKey(token)[1]}
        token={token}
        businessName={load.businessName}
        topInset={topInset}
        onJoined={() => {
          inviteTokens.clear();
          onClose(true);
        }}
        onNotNow={close}
      />
    );
  }
  if (view.kind === "loaded") return null;
  return (
    <SheetPage
      title={t("team.paste.title")}
      action={{ label: t("team.join.sheet.notNow"), onPress: close }}
      topInset={topInset}
      bottomInset={bottom}
    >
      <ReadNote
        isError={view.kind === "gone" || view.kind === "failed"}
        text={view.title}
        {...("body" in view && { line: view.body })}
        {...("action" in view && {
          retry: { label: view.action, onPress: view.kind === "gone" ? close : retry },
        })}
      />
    </SheetPage>
  );
}

/** Offline and already in the team are not errors. */
const IS_ERROR = new Set(["gone", "failed"]);

function Loaded({
  token,
  businessName,
  topInset,
  onJoined,
  onNotNow,
}: {
  token: string;
  businessName: string;
  topInset: number;
  onJoined: () => void;
  onNotNow: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const sheet = useJoinSheet(token, businessName);
  const { view, outcome } = sheet;
  const badPhone = outcome?.kind === "phone" ? outcome.text : null;
  const join = async () => {
    const done = await sheet.join();
    if (done?.kind === "joined") onJoined();
  };
  const isOver = outcome?.kind === "gone" || outcome?.kind === "already";
  return (
    <SheetPage
      title={view.title}
      lead={view.body}
      action={{ label: view.notNow, onPress: onNotNow }}
      topInset={topInset}
      bottomInset={bottom}
      footer={
        <>
          {outcome && outcome.kind !== "joined" && !badPhone ? (
            <FormNote {...(IS_ERROR.has(outcome.kind) ? { tone: "error" } : { announce: true })}>
              {outcome.text}
            </FormNote>
          ) : null}
          <Button loading={sheet.joining} disabled={isOver} onPress={() => void join()}>
            {view.join}
          </Button>
        </>
      }
    >
      <View style={styles.content}>
        <GroupCard>
          {view.rows.map((row) => (
            <ListRow key={row.label} title={row.label} value={row.value} />
          ))}
        </GroupCard>
        <PhoneInput
          label={view.phone}
          hint={view.phoneHint}
          countries={countryWords}
          value={sheet.phone}
          onChangeText={sheet.setPhone}
          textContentType="telephoneNumber"
          autoComplete="tel"
          {...(badPhone && { error: badPhone })}
        />
      </View>
    </SheetPage>
  );
}

const styles = StyleSheet.create({ content: { gap: tokens.space[4] } });
