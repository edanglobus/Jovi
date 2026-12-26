// Invitation screen (design 210:9005), opened by a jovi://join#t= link, or by Join a team (`paste`),
// which asks for the link first. Not signed in: names the
// business and offers log in or create account, keeping the token in memory. Signed in: the Join
// sheet. No inviter name or percent (#539). Words come from ../join-invite.ts.
import { LegacyButton as Button, radius, StateCard, space, textStyles, themed } from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSignedIn } from "../../auth";
import { JoinSheet } from "../components/JoinSheet";
import { PasteInvite } from "../components/PasteInvite";
import { useInvitation, useOpenedInviteToken } from "../hooks/use-join-invite";
import { inviteTokens, notNow, startSignIn } from "../join-invite";

export function InvitationScreen() {
  const styles = useStyles();
  const router = useRouter();
  const signedIn = useSignedIn();
  // The phone keeps the last link, so Join a team never looks at it. The pasted token stays here.
  const isPasting = useLocalSearchParams<{ paste?: string }>().paste !== undefined;
  const opened = useOpenedInviteToken();
  const [pasted, setPasted] = useState<string | null>(null);
  const token = isPasting ? pasted : opened;
  const home = () => router.replace("/");

  if (isPasting && !token) return <PasteInvite onToken={setPasted} />;

  if (signedIn && token) {
    return (
      <SafeAreaView style={styles.screen}>
        <JoinSheet token={token} onClose={home} />
      </SafeAreaView>
    );
  }
  return <SignedOut token={token} onHome={home} />;
}

function SignedOut({ token, onHome }: { token: string | null; onHome: () => void }) {
  const styles = useStyles();
  const router = useRouter();
  const { view, retry } = useInvitation(token);
  const signIn = (way: "log_in" | "create_account") => {
    if (!token) return;
    // Replace: once signed in, the tabs open the Join sheet (PendingJoin).
    router.replace(startSignIn(inviteTokens, token, way).href);
  };
  const leave = () => {
    notNow(inviteTokens);
    onHome();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        {view.kind === "loaded" ? (
          <>
            <View style={styles.top}>
              <Text style={styles.eyebrow}>{view.eyebrow}</Text>
              <Text accessibilityRole="header" style={styles.title}>
                {view.title}
              </Text>
            </View>
            <View style={styles.card}>
              <View style={styles.tile}>
                <Text style={styles.tileText}>{view.initials}</Text>
              </View>
              <Text style={styles.cardTitle}>{view.card}</Text>
              <Text style={styles.muted}>{view.cardBody}</Text>
              {view.benefits.map((line) => (
                <View key={line} style={styles.benefit}>
                  <View style={styles.dot} />
                  <Text style={styles.benefitText}>{line}</Text>
                </View>
              ))}
            </View>
            <View style={styles.actions}>
              <Button variant="accent" label={view.logIn} onPress={() => signIn("log_in")} />
              <Button
                variant="ghost"
                label={view.createAccount}
                onPress={() => signIn("create_account")}
              />
            </View>
          </>
        ) : view.kind === "loading" ? (
          <StateCard tone="neutral" title={view.title} />
        ) : view.kind === "gone" ? (
          <StateCard
            tone="danger"
            title={view.title}
            action={{ label: view.action, onPress: leave }}
          />
        ) : (
          <StateCard
            tone={view.kind === "offline" ? "warning" : "danger"}
            title={view.title}
            body={view.body}
            action={{ label: view.action, onPress: retry }}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.legacy.background },
  content: { flexGrow: 1, gap: space.xxl, padding: space.xl, justifyContent: "center" },
  top: { alignItems: "center", gap: space.sm },
  eyebrow: { ...textStyles.callout, color: colors.legacy.inkMuted },
  title: { ...textStyles.largeTitle, color: colors.legacy.ink, textAlign: "center" },
  card: {
    alignItems: "center",
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.legacy.surface,
  },
  tile: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.stage.back,
  },
  tileText: { ...textStyles.title2, color: colors.stage.words },
  cardTitle: { ...textStyles.headline, color: colors.legacy.ink, textAlign: "center" },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted, textAlign: "center" },
  benefit: { flexDirection: "row", alignItems: "center", gap: space.md, alignSelf: "stretch" },
  dot: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    backgroundColor: colors.legacy.accentSoft,
  },
  benefitText: { ...textStyles.body, color: colors.legacy.ink, flex: 1 },
  actions: { gap: space.sm },
}));
