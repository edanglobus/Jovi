// Phone ProblemCard (design/v4/servlex-look/11-empty-and-error.webp, "No connection"): a part that could not be read, or
// is on its way: a white card with Try again beside the words. A whole page that didn't load has a PictureCard.
import { Text, View } from "react-native";
import { useAnnounce } from "../use-announce";
import { useRoomy } from "../use-roomy";
import { TextLink } from "./TextLink";

export type ProblemCardProps = {
  title: string;
  body?: string | null | undefined;
  action?: { label: string; onPress: () => void } | null | undefined;
  /** Read aloud when it appears: it came in the place of something. */
  isAnnounced?: boolean;
};

export function ProblemCard({ title, body, action, isAnnounced = false }: ProblemCardProps) {
  const roomy = useRoomy();
  useAnnounce(isAnnounced ? [title, body].filter(Boolean).join(". ") : undefined);
  const look = body || action ? "font-[600] text-text-primary" : "font-[400] text-text-tertiary";
  return (
    <View
      className={`gap-3 rounded-sheet bg-bg-card px-4 py-3.5 ${roomy ? "flex-row items-center" : "flex-col items-start"}`}
    >
      <View accessible aria-live="polite" className={roomy ? "min-w-0 flex-1" : ""}>
        <Text className={`font-sans text-body ${look}`}>{title}</Text>
        {body ? (
          <Text className="font-sans text-body-small text-text-secondary">{body}</Text>
        ) : null}
      </View>
      {action ? <TextLink onPress={action.onPress}>{action.label}</TextLink> : null}
    </View>
  );
}
