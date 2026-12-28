// The items of an estimate or an invoice (B485, design phone-estimate.png): a row each, and the pressed one's
// three fields in its place.
import { estimateLimits, isBlankPricedLine, type PricedFormLine, tokens } from "@jovi/shared";
import { Button, GroupCard, Input, ListRow, TextLink } from "@jovi/ui";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { itemEdits } from "../item-edits";
import { type ItemRow, itemRows, type PricedPage, problemText } from "../priced-view";

type Props = {
  view: PricedPage;
  flow: ReturnType<typeof itemEdits> & { openItem: (at: number | null) => void };
};

/** `children`: what stands under them in the same card. */
export function PricedItems({ view, flow, children }: Props & { children?: ReactNode }) {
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
          {t("priced.addItem")}
        </Button>
      </View>,
    );
  }
  return (
    <GroupCard title={t("priced.items")}>
      {rows}
      {children}
    </GroupCard>
  );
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
  // Left blank it is 1 (checkPricedForm).
  quantity: { inputMode: "numeric", placeholder: "1" },
  price: { inputMode: "decimal" },
} as const;

function ItemFields({ view, flow, at, name }: Props & { at: number; name: string }) {
  const line = view.form.lines[at];
  if (!line) return null;
  const field = (part: keyof PricedFormLine, label: string, spoken: string) => {
    const error = problemText(`lines.${at}.${part}`, view.problems[`lines.${at}.${part}`]);
    return (
      <Input
        {...PARTS[part]}
        label={label}
        accessibilityLabel={spoken}
        value={line[part]}
        onChangeText={(typed) => flow.typeItem(at, part, typed)}
        {...(error && { error })}
        {...(part === "text" ? { autoFocus: at > 0 && isBlankPricedLine(line) } : SIDE)}
      />
    );
  };
  return (
    <View style={styles.fields}>
      {field("text", t("priced.item"), t("priced.itemNumber", { number: at + 1 }))}
      <View style={styles.side}>
        {field("quantity", t("priced.quantity"), t("priced.quantityOf", { item: name }))}
        {field("price", t("priced.price"), t("priced.priceOf", { item: name }))}
      </View>
      <View style={styles.ends}>
        <TextLink
          tone="danger"
          accessibilityLabel={t("priced.removeItem", { item: name })}
          onPress={() => flow.removeItem(at)}
        >
          {t("priced.remove")}
        </TextLink>
        <Button variant="secondary" size="sm" onPress={() => flow.openItem(null)}>
          {t("priced.done")}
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
