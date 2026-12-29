// One item of an estimate or an invoice in the new look (B936, design/v4/servlex-look 32, "Add an item"): what it is,
// how many and the price for one. What is typed is on the page at once, so closing it keeps it.
import { estimateLimits, isBlankPricedLine, type PricedFormLine } from "@jovi/shared";
import { Button, CountField, GroupCard, InputRow, TextLink } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { BottomSheet } from "../../shell";
import type { itemEdits } from "../item-edits";
import { centsText, lineCents, type PricedPage, problemText, wholeCount } from "../priced-view";

export type ItemFlow = ReturnType<typeof itemEdits> & { openItem: (at: number | null) => void };

type Props = { view: PricedPage; flow: ItemFlow; at: number };

/** An item that was in the saved one is changed, another one is added. */
const isSaved = ({ shown }: PricedPage, at: number) => at < (shown?.lines.length ?? 0);

export function ItemSheet({ view, flow, at }: Props) {
  const line = view.form.lines[at];
  if (!line) return null;
  const takeOut = () => {
    flow.removeItem(at);
    // The last one leaves a blank one open.
    flow.openItem(null);
  };
  const close = () => (isBlankPricedLine(line) ? takeOut() : flow.openItem(null));
  const isOld = isSaved(view, at);
  const cents = lineCents(line);
  const canAdd = line.text.trim() !== "" && cents !== null;
  return (
    <BottomSheet
      title={t(isOld ? "priced.editItem" : "priced.addAnItem")}
      closeLabel={t("priced.closeSheet")}
      onClose={close}
      footer={
        <Button disabled={!canAdd} onPress={() => flow.openItem(null)}>
          {cents === null
            ? t("priced.done")
            : t(isOld ? "priced.doneFor" : "priced.addFor", { amount: centsText(cents) })}
        </Button>
      }
    >
      <Fields view={view} flow={flow} at={at} line={line} />
      {isBlankPricedLine(line) ? null : (
        <View style={styles.middle}>
          <TextLink tone="danger" onPress={takeOut}>
            {t("priced.takeOut")}
          </TextLink>
        </View>
      )}
    </BottomSheet>
  );
}

function Fields({ view, flow, at, line }: Props & { line: PricedFormLine }) {
  const errorOf = (part: keyof PricedFormLine) =>
    problemText(`lines.${at}.${part}`, view.problems[`lines.${at}.${part}`]);
  const many = wholeCount(line.quantity);
  const by = (step: 1 | -1) => {
    const next = many === null ? null : wholeCount(String(many + step));
    return next === null ? undefined : () => flow.typeItem(at, "quantity", String(next));
  };
  return (
    <>
      <GroupCard>
        <InputRow
          icon="list"
          label={t("priced.whatItIs")}
          value={line.text}
          maxLength={estimateLimits.lineTextMaxChars}
          autoFocus={isBlankPricedLine(line)}
          onChangeText={(typed) => flow.typeItem(at, "text", typed)}
          error={errorOf("text")}
        />
      </GroupCard>
      <GroupCard>
        <CountField
          label={t("priced.howMany")}
          value={line.quantity}
          placeholder="1"
          onChangeText={(typed) => flow.typeItem(at, "quantity", typed)}
          less={{ label: t("priced.oneLess"), onPress: by(-1) }}
          more={{ label: t("priced.oneMore"), onPress: by(1) }}
          error={errorOf("quantity")}
        />
        <InputRow
          icon="wallet"
          label={t("priced.priceForOne")}
          value={line.price}
          placeholder="$0.00"
          inputMode="decimal"
          ltr
          onChangeText={(typed) => flow.typeItem(at, "price", typed)}
          error={errorOf("price")}
        />
      </GroupCard>
    </>
  );
}

const styles = StyleSheet.create({ middle: { alignItems: "center" } });
