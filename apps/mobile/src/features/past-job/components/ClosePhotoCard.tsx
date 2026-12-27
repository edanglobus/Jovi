// Close photo card (designs 268:9504 photo, 268:9584 did not load). Words in ../past-job.ts.
import { GroupCard, PressArea, radius, space, themed } from "@jovi/ui";
import { Image, View } from "react-native";
import { t } from "../../../i18n";
import { ReadNote } from "../../shell";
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
      <GroupCard title={t("pastJob.photo.title")}>
        <View style={styles.room}>
          <ReadNote text={card.message} retry={{ label: card.retry, onPress: onRetry }} />
        </View>
      </GroupCard>
    );
  }
  return (
    <GroupCard title={card.title} line={card.takenLine} note={card.hint}>
      <PressArea accessibilityRole="imagebutton" accessibilityLabel={card.hint} onPress={onOpen}>
        <Image
          source={{ uri: card.url }}
          style={styles.photo}
          resizeMode="cover"
          onError={() => onImageFailed(card.url)}
        />
      </PressArea>
    </GroupCard>
  );
}

const useStyles = themed((colors) => ({
  box: { height: 220, borderRadius: radius.lg, backgroundColor: colors.bg.selected },
  room: { padding: space.lg },
  photo: { height: 220, backgroundColor: colors.bg.selected },
}));
