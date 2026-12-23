// Today for someone who sees every job: one board per such business (ADR 0010), then anything
// else Today shows for them (a tech's offers from another business).
import { space } from "@jovi/ui";
import { Fragment, type ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useTabBarRoom } from "../../shell";
import { BusinessBoard } from "./BusinessBoard";
import { GetStartedCard } from "./GetStartedCard";

export function OwnerBoards({
  businessIds,
  children,
}: {
  businessIds: readonly string[];
  children?: ReactNode;
}) {
  const room = useTabBarRoom();
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: room + space.xxl }]}
    >
      {businessIds.map((id) => (
        <Fragment key={id}>
          <GetStartedCard businessId={id} />
          <BusinessBoard businessId={id} />
        </Fragment>
      ))}
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: space.xxl },
});
