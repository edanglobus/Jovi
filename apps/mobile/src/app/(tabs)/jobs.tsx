import { tokens } from "@jovi/shared";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useIsNewLook } from "../../features/appearance";
import { useSignedIn } from "../../features/auth";
import { CalendarButton, calendarRoute } from "../../features/calendar";
import { ChooseButton, JobsList } from "../../features/search";
import { TabScreen } from "../../features/shell";
import { JoinTeamCard } from "../../features/team";

export default function JobsTab() {
  const router = useRouter();
  const isNewLook = useIsNewLook();
  const signedIn = useSignedIn();
  const isInNone = signedIn !== null && Object.keys(signedIn.businesses).length === 0;
  return (
    <TabScreen
      tab="jobs"
      isList={!isInNone}
      titleAction={
        <View style={styles.actions}>
          <ChooseButton onOpen={() => router.push("/choose-jobs")} />
          {/* The new look has it on the bar. */}
          {isNewLook ? null : <CalendarButton onOpen={() => router.push(calendarRoute)} />}
        </View>
      }
    >
      {isInNone ? <JoinTeamCard /> : <JobsList />}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", alignItems: "center", gap: tokens.space[4] },
});
