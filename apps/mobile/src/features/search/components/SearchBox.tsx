// The Jobs tab search field (design Jobs / Filtered: soft fill, no label above).
import { colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, TextInput } from "react-native";
import { t } from "../../../i18n";

/** Same top as the API's q (jobFiltersSchema): over 100 characters is refused. */
const MAX_SEARCH = 100;

export function SearchBox({
  value,
  onChange,
}: {
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <TextInput
      accessibilityLabel={t("search.placeholder")}
      placeholder={t("search.placeholder")}
      placeholderTextColor={colors.inkFaint}
      value={value}
      onChangeText={onChange}
      maxLength={MAX_SEARCH}
      autoCorrect={false}
      returnKeyType="search"
      style={styles.field}
    />
  );
}

const styles = StyleSheet.create({
  field: {
    ...textStyles.body,
    color: colors.ink,
    backgroundColor: colors.soft,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
});
