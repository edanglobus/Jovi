// What a page says in the place of what it could not read, or while it reads (B354).
import { tokens } from "@jovi/shared";
import { Button, FormNote } from "@jovi/ui";
import { StyleSheet, View } from "react-native";

type Props = {
  text: string;
  /** More about it, under it. */
  line?: string | undefined;
  /** Red. No connection is not an error. */
  isError?: boolean;
  retry?: { label: string; onPress: () => void } | undefined;
};

export function ReadNote({ text, line, isError = false, retry }: Props) {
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
