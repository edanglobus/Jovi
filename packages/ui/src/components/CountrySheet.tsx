// The list of countries behind a PhoneInput's code. Not in the door: only PhoneInput opens it.
import { findPhoneCountries, type PhoneCountry, phoneCountryOf } from "@jovi/shared";
import { useState } from "react";
import { FlatList, Modal, Platform, StatusBar, Text, View } from "react-native";
import { Input } from "./Input";
import { ListRow } from "./ListRow";
import { TextLink } from "./TextLink";

export type CountryWords = {
  /** The code's name, read aloud, and the title of the list. */
  label: string;
  search: string;
  /** The search finds nothing. */
  none: string;
  close: string;
};

type Props = {
  visible: boolean;
  code: string;
  words: CountryWords;
  onPick: (code: string) => void;
  onClose: () => void;
};

const FILL = { flex: 1 } as const;
const TOP = 24;
// An iPhone's page sheet starts under the clock; Android's fills the screen.
const TOP_ROOM = {
  paddingTop: TOP + (Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0),
};
const BOTTOM_ROOM = { paddingBottom: 48 } as const;

export function CountrySheet({ visible, onClose, ...list }: Props) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      {/* Drawn while open only, so each time starts with an empty search. */}
      {visible ? <Countries {...list} onClose={onClose} /> : null}
    </Modal>
  );
}

function Countries({ code, words, onPick, onClose }: Omit<Props, "visible">) {
  const [typed, setTyped] = useState("");
  const picked = phoneCountryOf(code)?.name;
  const row = ({ item }: { item: PhoneCountry }) => (
    <ListRow
      title={item.name}
      value={`+${item.code}`}
      picked={item.name === picked}
      onPress={() => onPick(item.code)}
    />
  );
  return (
    <View className="bg-bg-surface" style={FILL}>
      <View className="gap-3 px-4 pb-3" style={TOP_ROOM}>
        <View className="flex-row items-center justify-between gap-x-4">
          <Text
            role="heading"
            className="min-w-0 flex-1 font-sans text-heading-2 text-text-primary"
          >
            {words.label}
          </Text>
          <TextLink onPress={onClose}>{words.close}</TextLink>
        </View>
        <Input
          label={words.search}
          hideLabel
          icon="search"
          placeholder={words.search}
          value={typed}
          onChangeText={setTyped}
          autoCorrect={false}
          autoComplete="off"
        />
      </View>
      <FlatList
        style={FILL}
        contentContainerStyle={BOTTOM_ROOM}
        data={findPhoneCountries(typed)}
        keyExtractor={(country) => country.name}
        renderItem={row}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          <Text className="px-4 py-3 font-sans text-body text-text-tertiary">{words.none}</Text>
        }
      />
    </View>
  );
}
