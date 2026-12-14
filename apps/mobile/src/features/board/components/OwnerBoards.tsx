// Today for someone who sees every job: one board per such business (ADR 0010), then anything
// else Today shows for them (a tech's offers from another business).
import { space } from "@jovi/ui";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { BusinessBoard } from "./BusinessBoard";

export function OwnerBoards({
  businessIds,
  children,
}: {
  businessIds: readonly string[];
  children?: ReactNode;
}) {
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {businessIds.map((id) => (
        <BusinessBoard key={id} businessId={id} />
      ))}
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: space.xxl, paddingBottom: space.xxl },
});
