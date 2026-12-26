// "Lucy Hart sent to Chris" over the tab bar after Assign or Move, with Change on the right.
import { onPersonLeaves, tokens } from "@jovi/shared";
import { PressArea, themed } from "@jovi/ui";
import { router } from "expo-router";
import { useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { sessionStore } from "../../auth";
import { assignedToast } from "../assigned-toast";

onPersonLeaves(sessionStore, assignedToast.clear);

export function AssignedToast() {
  const styles = useStyles();
  const view = useSyncExternalStore(assignedToast.listen, assignedToast.read);
  if (!view) return null;
  const change = () => {
    assignedToast.clear();
    router.push(view.route);
  };
  return (
    <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Text style={styles.text}>{view.text}</Text>
      <PressArea accessibilityRole="button" onPress={change} style={styles.change}>
        <Text style={styles.changeText}>{t("whoTakesIt.change")}</Text>
      </PressArea>
    </View>
  );
}

const useStyles = themed((colors) => ({
  toast: {
    position: "absolute",
    start: tokens.space[5],
    end: tokens.space[5],
    bottom: tokens.space[5],
    flexDirection: "row",
    alignItems: "center",
    paddingStart: tokens.space[4],
    paddingVertical: tokens.space[1],
    borderRadius: tokens.radius.sheet,
    borderWidth: 1,
    borderColor: colors.stage.line,
    backgroundColor: colors.stage.back,
  },
  text: { ...tokens.text.body, color: colors.stage.words, flex: 1 },
  change: { minHeight: 44, justifyContent: "center", paddingHorizontal: tokens.space[4] },
  changeText: {
    ...tokens.text.body,
    color: colors.stage.words,
    fontWeight: "600",
    textDecorationLine: "underline",
  },
}));
