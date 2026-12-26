// "Job sent · Offered to 3 · waiting" (design owner-companion-new-job, Today / Job sent) or "Added for Bright
// Home Services" (B436) above the tab bar, with Undo on the right. Undo rules live in ../sent-toast.ts (B233).
import { radius, space, textStyles, themed } from "@jovi/ui";
import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";
import { t } from "../../../i18n";
import { api } from "../../auth";
import { isGoodNews, readAgain, sentToast } from "../sent-toast";

// The Undo text looks small but still takes a 44 pt tap (ui-and-design.md).
const undoHitSlop = 12;

/** `shownIn`: the reads that list a job. The tabs give them, as those features import this one. */
export function JobSentToast({
  shownIn,
}: {
  shownIn: readonly ((businessId: string) => QueryKey)[];
}) {
  const styles = useStyles();
  const view = useSyncExternalStore(sentToast.listen, sentToast.read);
  const queryClient = useQueryClient();
  if (!view) return null;
  const undo = () =>
    sentToast.undo({
      call: (route, input) => api.call(route, input as never),
      rereads: readAgain(queryClient, shownIn),
    });
  return (
    <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
      {isGoodNews(view) ? <Text style={styles.check}>{t("newJob.sent.icon")}</Text> : null}
      <Text style={styles.text}>{view.text}</Text>
      {view.undo === null ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: view.undo === "sending", busy: view.undo === "sending" }}
          disabled={view.undo === "sending"}
          hitSlop={undoHitSlop}
          onPress={undo}
          style={({ pressed }) => (pressed || view.undo === "sending" ? styles.dim : null)}
        >
          <Text style={styles.undo}>{t("newJob.sent.undo")}</Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = themed((colors) => ({
  toast: {
    position: "absolute",
    start: space.xl,
    end: space.xl,
    bottom: space.xl,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.stage.line,
    backgroundColor: colors.stage.back,
  },
  check: { ...textStyles.headline, color: colors.stage.success },
  text: { ...textStyles.callout, color: colors.stage.words, flex: 1 },
  undo: { ...textStyles.headline, color: colors.stage.words },
  dim: { opacity: 0.5 },
}));
