// Filters of Customers (B1002, design/v4/servlex-look/customer-filters): each line says what is picked and opens its own
// choices in the same sheet. The list behind changes at every press; the button says how many fit.
import {
  type CustomerFilterPart,
  customerChoices,
  filterPartText,
  isSameMix,
  tokens,
  withFilterPart,
} from "@jovi/shared";
import { Button, ChoiceChips, GroupCard, ListRow } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { BottomSheet } from "../../shell";
import { PLAIN_MIX } from "../customers-read";
import type { FiltersView } from "../hooks/use-customer-filters";
import { FilterPart } from "./FilterPart";
import { KeepFilters } from "./KeepFilters";
import { SortChoices } from "./SortChoices";

const PARTS = [
  "lastJob",
  "standing",
  "jobCount",
  "paidCents",
  "owesCents",
  "jobTypeIds",
  "cities",
  "techIds",
] as const satisfies readonly CustomerFilterPart[];

type Shown = "all" | "sort" | "keep" | CustomerFilterPart;

const TITLES = {
  all: "customers.filter.title",
  sort: "customers.filter.sort",
  keep: "customers.filter.keep",
} as const;
const titleOf = (shown: Shown) =>
  t(
    shown in TITLES
      ? TITLES[shown as keyof typeof TITLES]
      : `customers.filter.${shown as CustomerFilterPart}`,
  );

export function CustomerFilterSheet({
  isOpen,
  filters,
  count,
  onClose,
}: {
  isOpen: boolean;
  filters: FiltersView;
  count: number;
  onClose: () => void;
}) {
  const [shown, setShown] = useState<Shown>("all");
  const back = () => setShown("all");
  const close = () => {
    back();
    onClose();
  };
  const isAll = shown === "all";
  return (
    <BottomSheet
      isOpen={isOpen}
      title={titleOf(shown)}
      closeLabel={t(isAll ? "customers.filter.close" : "customers.filter.backToAll")}
      onClose={isAll ? close : back}
      // The name is kept by its own button, over the keyboard.
      {...(shown !== "keep" && {
        footer: (
          <Footer {...{ shown, filters, count }} onShow={close} onKeep={() => setShown("keep")} />
        ),
      })}
    >
      <Content {...{ shown, filters, setShown, back }} />
    </BottomSheet>
  );
}

function Content({
  shown,
  filters,
  setShown,
  back,
}: {
  shown: Shown;
  filters: FiltersView;
  setShown: (next: Shown) => void;
  back: () => void;
}) {
  const { mix, onMix } = filters;
  if (shown === "all") return <Lines filters={filters} onOpen={setShown} />;
  if (shown === "keep") return <KeepFilters onKeep={filters.onKeep} onDone={back} />;
  if (shown === "sort") {
    return <SortChoices order={mix.order} onOrder={(order) => onMix({ ...mix, order })} />;
  }
  return (
    <FilterPart
      key={shown}
      part={shown}
      filters={mix.filters}
      words={filters.words}
      choices={filters.choices}
      onFilters={(next) => onMix({ ...mix, filters: next })}
    />
  );
}

/** Your filters, the sort, and a line for each thing to filter by. */
function Lines({ filters, onOpen }: { filters: FiltersView; onOpen: (next: Shown) => void }) {
  const { mix, kept, words, choices, onMix } = filters;
  // No line over nothing: a business may know no city, and only who sees every job gets the techs.
  const parts = PARTS.filter(
    (part) =>
      (part !== "cities" && part !== "techIds") ||
      choices.state !== "ready" ||
      customerChoices(part, mix.filters, words).length > 0,
  );
  return (
    <>
      {kept.length > 0 ? (
        <ChoiceChips
          label={t("customers.filter.yours")}
          choices={kept.map(({ id, name }) => ({ value: id, label: name }))}
          picked={kept.find((one) => isSameMix(one, mix))?.id ?? null}
          onPick={(id) => {
            const one = kept.find((each) => each.id === id);
            onMix(one ? { filters: one.filters, order: one.order } : PLAIN_MIX);
          }}
        />
      ) : null}
      <GroupCard>
        <ListRow
          title={t("customers.filter.sort")}
          value={t(`customers.order.${mix.order}`)}
          isSet={mix.order !== PLAIN_MIX.order}
          onPress={() => onOpen("sort")}
        />
      </GroupCard>
      <GroupCard>
        {parts.map((part) => {
          const { text, isOn } = filterPartText(part, mix.filters, words);
          return (
            <ListRow
              key={part}
              title={t(`customers.filter.${part}`)}
              value={text}
              isSet={isOn}
              onPress={() => onOpen(part)}
            />
          );
        })}
      </GroupCard>
    </>
  );
}

function Footer({
  shown,
  filters: { mix, kept, isOn, canKeep, onMix },
  count,
  onShow,
  onKeep,
}: {
  shown: Shown;
  filters: FiltersView;
  count: number;
  onShow: () => void;
  onKeep: () => void;
}) {
  const isPart = shown !== "all" && shown !== "sort" && shown !== "keep";
  const isNewMix = isOn && canKeep && !kept.some((one) => isSameMix(one, mix));
  return (
    <>
      <Button onPress={onShow}>
        {count === 0 ? t("customers.filter.showNone") : t("customers.filter.show", { count })}
      </Button>
      {shown === "all" && isOn ? (
        <View style={styles.ways}>
          <Button variant="tertiary" onPress={() => onMix({ ...mix, filters: PLAIN_MIX.filters })}>
            {t("customers.filter.clear")}
          </Button>
          {isNewMix ? (
            <Button variant="tertiary" onPress={onKeep}>
              {t("customers.filter.keep")}
            </Button>
          ) : null}
        </View>
      ) : null}
      {isPart && mix.filters[shown] !== undefined ? (
        <Button
          variant="tertiary"
          onPress={() => onMix({ ...mix, filters: withFilterPart(mix.filters, shown, undefined) })}
        >
          {t("customers.filter.clearOne")}
        </Button>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  // Under each other with large text.
  ways: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: tokens.space[4],
  },
});
