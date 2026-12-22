// Invite a tech (design 252:9095): Name, Mobile phone, Tech share and Share invite link, which
// opens the system share sheet (252:9175). Words and rules come from ../invite-tech.ts; the reads
// and the send from ../hooks/use-invite-tech.ts.
import {
  LegacyButton as Button,
  colors,
  Notice,
  ShareChoices,
  space,
  TextField,
  textStyles,
} from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useInviteTech } from "../hooks/use-invite-tech";

export function InviteTechScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ businessId?: string }>();
  const invite = useInviteTech(params.businessId ?? "");
  const { view, draft, outcome } = invite;
  const errors = outcome?.kind === "invalid" ? outcome.errors : {};
  const send = async () => {
    const done = await invite.send();
    if (done?.kind === "shared") router.back();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={space.sm}>
          <Text style={styles.cancel}>{t("team.invite.cancel")}</Text>
        </Pressable>
        <View style={styles.heading}>
          {invite.businessName ? (
            <Text style={styles.eyebrow}>
              {t("team.invite.eyebrow", { business: invite.businessName })}
            </Text>
          ) : null}
          <Text accessibilityRole="header" style={styles.title}>
            {view.title}
          </Text>
        </View>
        <TextField
          label={view.nameLabel}
          value={draft.name}
          onChangeText={invite.setName}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          error={errors.name ?? null}
        />
        <TextField
          label={view.phoneLabel}
          value={draft.phone}
          onChangeText={invite.setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          ltr
          error={errors.phone ?? null}
        />
        <View style={styles.share}>
          <Text style={styles.label}>{view.shareLabel}</Text>
          <ShareChoices
            follow={view.defaultChoice}
            custom={view.customChoice}
            onPick={invite.pick}
            onStep={invite.step}
          />
        </View>
        <Text style={styles.note}>{view.note}</Text>
        {outcome?.kind === "failed" ? <Notice tone="warning" body={outcome.text} /> : null}
        <Button
          variant="accent"
          label={view.send}
          loading={invite.sending}
          onPress={() => void send()}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: space.lg, padding: space.lg },
  cancel: { ...textStyles.body, color: colors.accent },
  heading: { gap: space.xs },
  eyebrow: { ...textStyles.callout, color: colors.inkMuted },
  title: { ...textStyles.largeTitle, color: colors.ink },
  share: { gap: space.sm },
  label: { ...textStyles.subhead, color: colors.inkMuted },
  note: { ...textStyles.callout, color: colors.inkMuted },
});
