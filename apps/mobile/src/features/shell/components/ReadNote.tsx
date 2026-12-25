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
      <FormNote announce tone={isError ? "error" : "neutral"}>
        {text}
      </FormNote>
      {line ? <FormNote>{line}</FormNote> : null}
      {retry ? (
        <Button variant="secondary" onPress={retry.onPress}>
          {retry.label}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ note: { gap: tokens.space[3] } });
