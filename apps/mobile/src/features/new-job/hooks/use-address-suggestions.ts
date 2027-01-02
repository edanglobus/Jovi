// The New job address field's suggestions (B82): a thin React shell over address-search.ts.
import {
  type AddressSuggestion,
  type AddressTrouble,
  type CustomerProperty,
  customerAddresses,
  resolveAddress as resolveAddressRoute,
  suggestAddresses as suggestAddressesRoute,
} from "@jovi/shared";
import { randomUUID } from "expo-crypto";
import { useEffect, useMemo, useState } from "react";
import { api, valueOrThrow } from "../../auth";
import { type AddressPick, createAddressSearch } from "../address-search";
import { type AddressRow, addressRows, propertyRows } from "../address-suggest";

export function useAddressSuggestions(input: {
  /** null: no business is picked yet, so nothing is asked. */
  businessId: string | null;
  lastAddress: string | null;
  /** The customer's that fit the field now (B620). */
  properties: readonly CustomerProperty[];
  /** Fills the street field with a picked row; placeId null for a saved address. */
  onPick: (pick: AddressPick) => void;
}) {
  const { businessId, properties, onPick } = input;
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [trouble, setTrouble] = useState<AddressTrouble | null>(null);
  const [typed, setTyped] = useState("");
  // The list shows while the owner types in the field, and hides after a pick.
  const [open, setOpen] = useState(false);

  const search = useMemo(
    () =>
      createAddressSearch({
        suggest: async (body) =>
          valueOrThrow(
            await api.call(suggestAddressesRoute, {
              body: { businessId: businessId ?? "", ...body },
            }),
          ).suggestions,
        resolve: async (body) =>
          valueOrThrow(
            await api.call(resolveAddressRoute, {
              body: { businessId: businessId ?? "", ...body },
            }),
          ).address,
        newSessionToken: randomUUID,
        onSuggestions: setSuggestions,
        onTrouble: setTrouble,
      }),
    [businessId],
  );
  useEffect(
    () => () => {
      search.stop();
      // Another business: its search starts with the next letter.
      setSuggestions([]);
      setTrouble(null);
    },
    [search],
  );

  const rows = open
    ? addressRows({ typed, lastAddress: input.lastAddress, properties, suggestions })
    : propertyRows(properties);
  const type = (text: string) => {
    setTyped(text);
    setOpen(true);
    // With no business nothing is asked, so nothing is missing.
    if (businessId) search.type(text);
  };
  return {
    rows,
    /** Why a search has no rows (B678, B1005). */
    trouble,
    type,
    /** The field is pressed: an address typed by hand before it opened is searched now. */
    resume: (
      { street, picked }: { street: string; picked: unknown },
      customer: Parameters<typeof customerAddresses>[0],
    ) => {
      const isKnown =
        picked !== null || customerAddresses(customer).some(({ address }) => address === street);
      if (street !== "" && street !== search.typed && !isKnown) type(street);
    },
    /** What is typed stays as it is, with no list under it. */
    close: () => setOpen(false),
    pick: async (row: AddressRow) => {
      setOpen(false);
      await search.pick(row, onPick);
    },
  };
}
