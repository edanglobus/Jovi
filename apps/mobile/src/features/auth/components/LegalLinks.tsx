import { FormNote, space, TextLink, textStyles, themed } from "@jovi/ui";
import { useEffect, useReducer, useState } from "react";
import { Linking, Text, View } from "react-native";
import { config } from "../../../config";
import { createLegalLinks } from "../legal-links";

/**
 * The agree sentence and its links (B325). Two buttons under it, not words inside it: a screen
 * reader on iOS can't reach a link inside a text.
 */
export function LegalLinks() {
  const styles = useStyles();
  const [legal] = useState(() =>
    createLegalLinks({
      apiUrl: config.EXPO_PUBLIC_API_URL,
      openUrl: (url) => Linking.openURL(url),
    }),
  );
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => legal.subscribe(redraw), [legal]);
  const view = legal.view();
  if (!view) return null;
  return (
    <View style={styles.box}>
      <Text style={styles.sentence}>{view.sentence}</Text>
      <View style={styles.links}>
        {view.links.map(({ label, url }) => (
          <TextLink key={url} role="link" onPress={() => void legal.open(url)}>
            {label}
          </TextLink>
        ))}
      </View>
      {view.failed ? <FormNote tone="error">{view.failed}</FormNote> : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  box: { alignItems: "center", gap: space.md },
  sentence: { ...textStyles.footnote, color: colors.legacy.inkMuted, textAlign: "center" },
  links: { flexDirection: "row", gap: space.xxl },
}));
