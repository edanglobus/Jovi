// Close photo card (designs 268:9504 photo, 268:9584 did not load). Words in ../past-job.ts.
import { LegacyButton as Button, radius, space, textStyles, themed } from "@jovi/ui";
import { Image, Pressable, Text, View } from "react-native";
import type { ClosePhotoCard as Card } from "../past-job";

export function ClosePhotoCard({
  card,
  onOpen,
  onImageFailed,
  onRetry,
}: {
  card: Card;
  onOpen: () => void;
  onImageFailed: (url: string) => void;
  onRetry: () => void;
}) {
  const styles = useStyles();
  if (card.kind === "none") return null;
  if (card.kind === "loading") return <View style={styles.box} />;
  if (card.kind === "failed") {
    return (
      <View style={[styles.box, styles.center]}>
        <Text style={styles.muted}>{card.message}</Text>
        <Button variant="outline" size="small" label={card.retry} onPress={onRetry} />
      </View>
    );
  }
  return (
    <View style={styles.card}>
      <Text style={styles.headline}>{card.title}</Text>
      <Text style={styles.muted}>{card.takenLine}</Text>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={card.hint} onPress={onOpen}>
        <Image
          source={{ uri: card.url }}
          style={styles.photo}
          resizeMode="cover"
          onError={() => onImageFailed(card.url)}
        />
      </Pressable>
      <Text style={styles.caption}>{card.hint}</Text>
    </View>
  );
}

const useStyles = themed((colors) => ({
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.legacy.surface,
  },
  box: {
    height: 220,
    gap: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.legacy.soft,
  },
  center: { alignItems: "center", justifyContent: "center" },
  photo: { height: 220, borderRadius: radius.lg, backgroundColor: colors.legacy.soft },
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  caption: { ...textStyles.caption, color: colors.legacy.inkMuted },
}));
