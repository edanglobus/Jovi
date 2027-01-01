import { FormNote, space, TextLink, textStyles, themed } from "@jovi/ui";
import { Fragment, useEffect, useReducer, useState } from "react";
import { Linking, Text, View } from "react-native";
import { config } from "../../../config";
import { createLegalLinks } from "../legal-links";

/**
 * The agree sentence and its links (B325). The links are buttons beside the words, never inside one text: a screen
 * reader on iOS can't reach those.
 */
export function LegalLinks({
  isOnBlue = false,
  isInside = false,
}: {
  isOnBlue?: boolean;
  /** The links stand in the sentence itself (the new look), not in a row under it. */
  isInside?: boolean;
}) {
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
  const sentence = [styles.sentence, isOnBlue && styles.onBlue];
  return (
    <View style={styles.box}>
      {isInside ? null : <Text style={sentence}>{view.sentence}</Text>}
      <View style={isInside ? styles.inside : styles.links}>
        {view.links.map(({ label, url }, at) => (
          <Fragment key={url}>
            {isInside ? <Text style={sentence}>{view.words[at]}</Text> : null}
            <TextLink
              role="link"
              {...(isOnBlue && { tone: "onBlue" })}
              onPress={() => void legal.open(url)}
            >
              {label}
            </TextLink>
          </Fragment>
        ))}
      </View>
      {view.failed && isOnBlue ? (
        <Text role="alert" style={[styles.sentence, styles.onBlue]}>
          {view.failed}
        </Text>
      ) : null}
      {view.failed && !isOnBlue ? <FormNote tone="error">{view.failed}</FormNote> : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  box: { alignItems: "center", gap: space.md },
  sentence: { ...textStyles.footnote, color: colors.legacy.inkMuted, textAlign: "center" },
  onBlue: { color: colors.day.text },
  inside: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    columnGap: space.xs,
  },
  links: { flexDirection: "row", gap: space.xxl },
}));
