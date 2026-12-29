// Invitation screen (design 210:9005), opened by a jovi://join#t= link, or by Join a team (`paste`),
// which asks for the link first. Not signed in: names the
// business and offers log in or create account, keeping the token in memory. Signed in: the Join
// sheet. No inviter name or percent (#539). Words come from ../join-invite.ts.
import { tokens } from "@jovi/shared";
import { Button, GroupCard, ListRow, NewGroups, SheetPage } from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { ReadNote } from "../../shell";
import { BusinessMark } from "../components/BusinessMark";
import { JoinPage } from "../components/JoinSheet";
import { PasteInvite } from "../components/PasteInvite";
import { WhatYouGet } from "../components/WhatYouGet";
import { useInvitation, useOpenedInviteToken } from "../hooks/use-join-invite";
import { inviteTokens, notNow, startSignIn } from "../join-invite";

export function InvitationScreen() {
  return useIsNewLook() ? (
    <NewGroups>
      <Invitation />
    </NewGroups>
  ) : (
    <Invitation />
  );
}

function Invitation() {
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
    return <JoinPage token={token} onClose={home} />;
  }
  return <SignedOut token={token} onHome={home} />;
}

function SignedOut({ token, onHome }: { token: string | null; onHome: () => void }) {
  const { top, bottom } = useSafeAreaInsets();
  const router = useRouter();
  const isNewLook = useIsNewLook();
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

  if (view.kind === "loaded") {
    return (
      <SheetPage
        ground="page"
        topInset={top}
        bottomInset={bottom}
        title={view.title}
        mark={<BusinessMark name={view.businessName} />}
        lead={isNewLook ? t("team.join.look.body", { business: view.businessName }) : view.body}
        footer={
          <>
            <Button onPress={() => signIn("log_in")}>{view.logIn}</Button>
            <Button variant="tertiary" onPress={() => signIn("create_account")}>
              {view.createAccount}
            </Button>
          </>
        }
      >
        {isNewLook ? (
          <WhatYouGet />
        ) : (
          <GroupCard>
            {view.benefits.map(({ icon, text }) => (
              <ListRow key={text} icon={icon} title={text} />
            ))}
          </GroupCard>
        )}
      </SheetPage>
    );
  }
  const isGone = view.kind === "gone";
  return (
    <View style={styles.note}>
      <ReadNote
        isError={isGone || view.kind === "failed"}
        text={view.title}
        {...("body" in view && { line: view.body })}
        {...("action" in view && {
          retry: { label: view.action, onPress: isGone ? leave : retry },
        })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  note: { flex: 1, justifyContent: "center", paddingHorizontal: tokens.space[4] },
});
