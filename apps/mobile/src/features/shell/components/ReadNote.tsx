// What a page says in the place of what it could not read, or while it reads (B354).
import { tokens } from "@jovi/shared";
import { Button, FormNote, ProblemCard } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { useIsNewLook } from "../../appearance";
import { NotLoaded } from "./NotLoaded";

type Props = {
  text: string;
  /** More about it, under it. */
  line?: string | undefined;
  /** Red. No connection is not an error. */
  isError?: boolean;
  /** It stands for the whole page: the new look then has the picture, and a way to tell us. */
  isPage?: boolean;
  retry?: { label: string; onPress: () => void } | undefined;
};

export function ReadNote({ text, line, isError = false, isPage = false, retry }: Props) {
  const isNewLook = useIsNewLook();
  if (isNewLook && isPage && isError && retry) return <NotLoaded onRetry={retry.onPress} />;
  // Only words while it reads: a line of its own is enough.
  if (isNewLook && (line || retry)) {
    return <ProblemCard isAnnounced title={text} body={line} action={retry} />;
  }
  return (
    <View style={styles.note}>
      {/* Both lines are one stop for a screen reader, and both are read out. */}
      <View accessible style={styles.words}>
        <FormNote announce tone={isError ? "error" : "neutral"}>
          {text}
        </FormNote>
        {line ? <FormNote announce>{line}</FormNote> : null}
      </View>
      {retry ? (
        <Button variant="secondary" onPress={retry.onPress}>
          {retry.label}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { gap: tokens.space[3] },
  words: { gap: tokens.space[1] },
});
