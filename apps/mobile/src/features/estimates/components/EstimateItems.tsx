// The items of the estimate (B485, design phone-estimate.png): a row each, and the pressed one's three
// fields in its place.
import { type EstimateFormLine, estimateLimits, isBlankEstimateLine, tokens } from "@jovi/shared";
import { Button, GroupCard, Input, ListRow, TextLink } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { EstimateFlow, EstimatePageView } from "../estimate-flow";
import { type ItemRow, itemRows, problemText } from "../estimate-view";

type Props = { view: EstimatePageView; flow: EstimateFlow };

export function EstimateItems({ view, flow }: Props) {
  const { form, isEditing, openItem } = view;
  const rows = itemRows(view).map((row, at) =>
    at === openItem ? (
      <ItemFields key={row.id} view={view} flow={flow} at={at} name={row.name} />
    ) : (
      <Item key={row.id} row={row} onPress={isEditing ? () => flow.openItem(at) : undefined} />
    ),
  );
  if (isEditing) {
    rows.push(
      <View key="add" style={styles.add}>
        <Button
          variant="tertiary"
          icon="plus"
          disabled={form.lines.length >= estimateLimits.maxLines}
          onPress={flow.addItem}
        >
          {t("estimates.addItem")}
        </Button>
      </View>,
    );
  }
  return <GroupCard title={t("estimates.items")}>{rows}</GroupCard>;
}

function Item({
  row: { name, line, amount, hasProblem },
  onPress,
}: {
  row: ItemRow;
  onPress: (() => void) | undefined;
}) {
  return (
    <ListRow
      title={name}
      line={line}
      tone={hasProblem ? "error" : "neutral"}
      amount={amount}
      {...(onPress && { onPress })}
    />
  );
}

const PARTS = {
  text: { inputMode: "text", maxLength: estimateLimits.lineTextMaxChars },
  quantity: { inputMode: "numeric" },
  price: { inputMode: "decimal" },
} as const;

function ItemFields({ view, flow, at, name }: Props & { at: number; name: string }) {
  const line = view.form.lines[at];
  if (!line) return null;
  const field = (part: keyof EstimateFormLine, label: string, spoken: string) => {
    const error = problemText(`lines.${at}.${part}`, view.problems[`lines.${at}.${part}`]);
    return (
      <Input
        {...PARTS[part]}
        label={label}
        accessibilityLabel={spoken}
        value={line[part]}
        onChangeText={(typed) => flow.typeItem(at, part, typed)}
        {...(error && { error })}
        {...(part === "text" ? { autoFocus: at > 0 && isBlankEstimateLine(line) } : SIDE)}
      />
    );
  };
  return (
    <View style={styles.fields}>
      {field("text", t("estimates.item"), t("estimates.itemNumber", { number: at + 1 }))}
      <View style={styles.side}>
        {field("quantity", t("estimates.quantity"), t("estimates.quantityOf", { item: name }))}
        {field("price", t("estimates.price"), t("estimates.priceOf", { item: name }))}
      </View>
      <View style={styles.ends}>
        <TextLink
          tone="danger"
          accessibilityLabel={t("estimates.removeItem", { item: name })}
          onPress={() => flow.removeItem(at)}
        >
          {t("estimates.remove")}
        </TextLink>
        <Button variant="secondary" size="sm" onPress={() => flow.openItem(null)}>
          {t("estimates.done")}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  add: { alignItems: "flex-start" },
  fields: { gap: tokens.space[3], padding: tokens.space[4] },
  // Side by side while large text leaves room for both.
  side: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space[3] },
  half: { flexGrow: 1, flexBasis: 120 },
  ends: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
const SIDE = { style: styles.half };
