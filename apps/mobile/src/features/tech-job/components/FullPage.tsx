// The frame of a page with one thing on it (an offer, a message, a read that failed): long text scrolls.

import { tokens } from "@jovi/shared";
import { themed } from "@jovi/ui";
import type { ReactNode } from "react";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export function FullPage({ at, children }: { at: "middle" | "bottom"; children: ReactNode }) {
  const styles = useStyles();
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, at === "bottom" && styles.bottom]}>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themed((colors) => ({
  page: { flex: 1, backgroundColor: colors.bg.page },
  content: { flexGrow: 1, justifyContent: "center", padding: tokens.space[4] },
  bottom: { justifyContent: "flex-end" },
}));
