// The properties of a customer in the Edit sheet (B620): a name and an address each, e.g. the buildings
// of a property management company.
import {
  CUSTOMER_ADDRESS_MAX,
  CUSTOMER_NAME_MAX,
  CUSTOMER_PROPERTIES_MAX,
  EMPTY_PROPERTY,
  type PropertyForm,
  tokens,
} from "@jovi/shared";
import { Button, FieldCard, FormNote, Input, TextLink, themed } from "@jovi/ui";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import type { useEditCustomer } from "../hooks/use-edit-customer";

const PLAIN = { autoComplete: "off", autoCapitalize: "words" } as const;

export function PropertyFields({ edit }: { edit: ReturnType<typeof useEditCustomer> }) {
  const styles = useStyles();
  const { problems, change, setProperties } = edit;
  const { properties } = edit.form;
  const type = (at: number, part: keyof PropertyForm, text: string) =>
    change(
      { properties: properties.map((row, one) => (one === at ? { ...row, [part]: text } : row)) },
      `properties.${at}.${part}`,
    );
  return (
    <View style={styles.list}>
      <Text accessibilityRole="header" style={styles.title}>
        {t("customers.properties")}
      </Text>
      {properties.length === 0 ? <FormNote>{t("customers.properties.hint")}</FormNote> : null}
      {properties.map((row, at) => {
        const number = at + 1;
        return (
          // Properties have no id: every field is controlled, so the place will do.
          <View key={`property ${number}`} style={styles.property}>
            <FieldCard>
              <Input
                {...PLAIN}
                label={t("customers.property.label", { number })}
                value={row.label}
                maxLength={CUSTOMER_NAME_MAX}
                onChangeText={(text) => type(at, "label", text)}
                error={problems[`properties.${at}.label`]}
              />
              <Input
                {...PLAIN}
                label={t("customers.property.address", { number })}
                value={row.address}
                maxLength={CUSTOMER_ADDRESS_MAX}
                onChangeText={(text) => type(at, "address", text)}
                error={problems[`properties.${at}.address`]}
              />
            </FieldCard>
            <TextLink onPress={() => setProperties(properties.filter((_, one) => one !== at))}>
              {t("customers.property.remove", { number })}
            </TextLink>
          </View>
        );
      })}
      {problems.properties ? <FormNote tone="error">{problems.properties}</FormNote> : null}
      <Button
        variant="secondary"
        size="md"
        icon="plus"
        disabled={properties.length >= CUSTOMER_PROPERTIES_MAX}
        onPress={() => setProperties([...properties, EMPTY_PROPERTY])}
      >
        {t("customers.property.add")}
      </Button>
    </View>
  );
}

const useStyles = themed((colors) => ({
  list: { gap: tokens.space[4] },
  title: { ...tokens.text.title, color: colors.text.primary },
  property: { gap: tokens.space[3] },
}));
