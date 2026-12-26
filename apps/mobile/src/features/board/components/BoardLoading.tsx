// The shape of a board while its first read is on its way (B821), so the page doesn't jump when it comes.
import { GroupCard, LoadingRows, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";

export function BoardLoading() {
  return (
    // One stop for a screen reader: the empty cards say nothing.
    <View accessible aria-busy aria-label={t("board.loading")} style={styles.cards}>
      <GroupCard title={t("board.needsYou")}>
        <LoadingRows />
      </GroupCard>
      <GroupCard title={t("board.techs")}>
        <LoadingRows rows={3} shape="avatar" />
      </GroupCard>
    </View>
  );
}

const styles = StyleSheet.create({ cards: { gap: space.lg } });
