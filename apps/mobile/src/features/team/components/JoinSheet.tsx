// Join sheet (design 102:2947): "Join {business}?", Role Tech, "Already in" when the person has
// other businesses, Join this business and Not now. No inviter name or share (#539). Words come
// from ../join-invite.ts; the join from ../hooks/use-join-invite.ts.
import {
  LegacyButton as Button,
  PhoneInput,
  radius,
  StateCard,
  space,
  textStyles,
  themed,
} from "@jovi/ui";
import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { countryWords } from "../../../i18n";
import { useInvitation, useJoinSheet } from "../hooks/use-join-invite";
import { invitationKey, inviteTokens, notNow } from "../join-invite";

/** Reads the invite, then shows the sheet. onClose: joined (go to Today) or closed. */
export function JoinSheet({
  token,
  onClose,
}: {
  token: string;
  onClose: (joined: boolean) => void;
}) {
  const { load, view, retry } = useInvitation(token);
  const close = () => {
    notNow(inviteTokens);
    onClose(false);
  };
  return (
    <Frame onClose={close}>
      {load.status === "loaded" ? (
        <Loaded
          key={invitationKey(token)[1]}
          token={token}
          businessName={load.businessName}
          onJoined={() => {
            inviteTokens.clear();
            onClose(true);
          }}
          onNotNow={close}
        />
      ) : view.kind === "loading" ? (
        <StateCard inline tone="neutral" title={view.title} />
      ) : view.kind === "gone" ? (
        <StateCard
          inline
          tone="danger"
          title={view.title}
          action={{ label: view.action, onPress: close }}
        />
      ) : view.kind === "loaded" ? null : (
        <StateCard
          inline
          tone={view.kind === "offline" ? "warning" : "danger"}
          title={view.title}
          body={view.body}
          action={{ label: view.action, onPress: retry }}
        />
      )}
    </Frame>
  );
}

/** The sheet at the bottom; it stays over an iPhone's keyboard. */
function Frame({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const styles = useStyles();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.over}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable accessibilityRole="button" style={styles.shade} onPress={onClose} />
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Loaded({
  token,
  businessName,
  onJoined,
  onNotNow,
}: {
  token: string;
  businessName: string;
  onJoined: () => void;
  onNotNow: () => void;
}) {
  const styles = useStyles();
  const sheet = useJoinSheet(token, businessName);
  const { view, outcome } = sheet;
  const badPhone = outcome?.kind === "phone" ? outcome.text : null;
  const join = async () => {
    const done = await sheet.join();
    if (done?.kind === "joined") onJoined();
  };
  return (
    <>
      <View style={styles.top}>
        <View style={styles.tile}>
          <Text style={styles.tileText}>{view.initials}</Text>
        </View>
        <Text style={styles.eyebrow}>{view.eyebrow}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {view.title}
        </Text>
        <Text style={styles.body}>{view.body}</Text>
      </View>
      <View style={styles.rows}>
        {view.rows.map((row, i) => (
          <View key={row.label} style={[styles.row, i > 0 && styles.line]}>
            <Text style={styles.rowLabel}>{row.label}</Text>
            <Text style={styles.rowValue}>{row.value}</Text>
          </View>
        ))}
      </View>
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
      {outcome && outcome.kind !== "joined" && !badPhone ? (
        <StateCard
          inline
          tone={
            outcome.kind === "already"
              ? "neutral"
              : outcome.kind === "offline"
                ? "warning"
                : "danger"
          }
          title={outcome.text}
        />
      ) : null}
      <Button
        variant="accent"
        label={view.join}
        loading={sheet.joining}
        disabled={outcome?.kind === "gone" || outcome?.kind === "already"}
        onPress={() => void join()}
      />
      <Button variant="ghost" label={view.notNow} onPress={onNotNow} />
    </>
  );
}

const useStyles = themed((colors) => ({
  over: { flex: 1 },
  shade: { flex: 1 },
  sheet: {
    maxHeight: "85%",
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  content: { gap: space.lg, padding: space.xl },
  top: { alignItems: "center", gap: space.sm },
  tile: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.stage.back,
  },
  tileText: { ...textStyles.title2, color: colors.stage.words },
  eyebrow: { ...textStyles.callout, color: colors.legacy.inkMuted },
  title: { ...textStyles.title2, color: colors.legacy.ink, textAlign: "center" },
  body: { ...textStyles.callout, color: colors.legacy.inkMuted, textAlign: "center" },
  rows: {
    borderRadius: radius.lg,
    backgroundColor: colors.legacy.background,
    paddingHorizontal: space.lg,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48 },
  line: { borderTopWidth: 1, borderTopColor: colors.legacy.separator },
  rowLabel: { ...textStyles.body, color: colors.legacy.inkMuted, flex: 1 },
  rowValue: { ...textStyles.body, color: colors.legacy.ink, flexShrink: 1 },
}));
