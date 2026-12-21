// The photo row of Check and close (B67, design 251:8904, 251:8965): Add a photo, or the Photo
// added card with its thumbnail and Change. The words come from ../close-photo.ts.
import { colors, Icon, Notice, radius, space, textStyles } from "@jovi/ui";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { errorMessage, t } from "../../../i18n";
import { type ClosePhotoState, photoLine, sheetRows, showOfflineNote } from "../close-photo";
import type { PreviewView } from "../close-preview";
import type { useClosePhoto } from "../hooks/use-close-photo";
import { PhotoFull } from "./PhotoFull";
import { PhotoSheet } from "./PhotoSheet";

/** The photo row with its sheet, full view and offline note. */
export function PhotoStep({
  photo,
  preview,
}: {
  photo: ReturnType<typeof useClosePhoto>;
  preview: PreviewView;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [fullUri, setFullUri] = useState<string | null>(null);
  const { state } = photo;
  return (
    <>
      <ClosePhoto
        state={state}
        offline={preview.kind === "offline"}
        listed={photo.listed}
        onOpenSheet={() => setSheetOpen(true)}
        onSee={() => setFullUri(state.kind === "added" ? state.uri : null)}
      />
      {showOfflineNote(state, preview) ? (
        <Notice tone="warning" body={t("close.photo.offlineNote")} />
      ) : null}
      <PhotoSheet
        rows={sheetRows(state)}
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onPick={(row) => void (row === "remove" ? photo.remove() : photo.pick(row))}
      />
      <PhotoFull uri={fullUri} onClose={() => setFullUri(null)} />
    </>
  );
}

function ClosePhoto({
  state,
  offline,
  listed,
  onOpenSheet,
  onSee,
}: {
  state: ClosePhotoState;
  /** The split preview is offline: the photo waits to upload. */
  offline: boolean;
  /** A close took it into the action list: it can no longer change. */
  listed: boolean;
  onOpenSheet: () => void;
  onSee: () => void;
}) {
  if (state.kind === "added") {
    return (
      <View style={styles.card}>
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={t("close.photo.see")}
          style={styles.added}
          onPress={onSee}
        >
          <Image source={{ uri: state.uri }} style={styles.thumb} />
          <View style={styles.words}>
            <Text style={styles.headline}>{t("close.photo.added")}</Text>
            <Text style={styles.muted}>{photoLine(state.sizeBytes, offline)}</Text>
          </View>
        </Pressable>
        {listed ? null : (
          <Pressable accessibilityRole="button" onPress={onOpenSheet} hitSlop={space.sm}>
            <Text style={styles.link}>{t("close.photo.change")}</Text>
          </Pressable>
        )}
      </View>
    );
  }
  const working = state.kind === "working";
  return (
    <View style={styles.block}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: working, disabled: working }}
        disabled={working}
        style={styles.card}
        onPress={onOpenSheet}
      >
        <View style={styles.words}>
          <Text style={styles.headline}>
            {working ? t("close.photo.working") : t("close.photo.add")}
          </Text>
          {working ? null : <Text style={styles.muted}>{t("close.photo.optional")}</Text>}
        </View>
        <Icon name="chevron-forward" color={colors.inkFaint} />
      </Pressable>
      {state.kind === "failed" ? (
        <Text style={styles.problem} accessibilityRole="alert">
          {errorMessage({ code: state.code, message: "" })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  added: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.lg },
  thumb: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.soft },
  words: { flex: 1, gap: space.xs },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  link: { ...textStyles.headline, color: colors.accent },
  problem: { ...textStyles.footnote, color: colors.danger },
});
