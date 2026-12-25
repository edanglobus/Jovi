// The New job address field's suggestions (B82): a thin React shell over address-search.ts.
import {
  type AddressSuggestion,
  type CustomerProperty,
  resolveAddress as resolveAddressRoute,
  suggestAddresses as suggestAddressesRoute,
} from "@jovi/shared";
import { randomUUID } from "expo-crypto";
import { useEffect, useMemo, useState } from "react";
import { api, valueOrThrow } from "../../auth";
import { createAddressSearch } from "../address-search";
import { type AddressRow, addressRows, propertyRows } from "../address-suggest";

export function useAddressSuggestions(input: {
  /** null: no business is picked yet, so nothing is asked. */
  businessId: string | null;
  lastAddress: string | null;
  /** The customer's that fit the field now (B620). */
  properties: readonly CustomerProperty[];
  /** Fills the street field with a picked row; placeId null for a saved address. */
  onPick: (pick: { street: string; placeId: string | null }) => void;
}) {
  const { businessId, properties, onPick } = input;
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [typed, setTyped] = useState("");
  // The list shows while the owner types in the field, and hides after a pick.
  const [open, setOpen] = useState(false);

  const search = useMemo(
    () =>
      createAddressSearch({
        suggest: async (body) =>
          businessId
            ? valueOrThrow(await api.call(suggestAddressesRoute, { body: { businessId, ...body } }))
                .suggestions
            : [],
        resolve: async (body) =>
          valueOrThrow(
            await api.call(resolveAddressRoute, {
              body: { businessId: businessId ?? "", ...body },
            }),
          ).address,
        newSessionToken: randomUUID,
        onSuggestions: setSuggestions,
      }),
    [businessId],
  );
  useEffect(
    () => () => {
      search.stop();
      // Another business: its search starts with the next letter.
      setSuggestions([]);
    },
    [search],
  );

  const rows = open
    ? addressRows({ typed, lastAddress: input.lastAddress, properties, suggestions })
    : propertyRows(properties);
  return {
    rows,
    type: (text: string) => {
      setTyped(text);
      setOpen(true);
      search.type(text);
    },
    pick: async (row: AddressRow) => {
      setOpen(false);
      onPick(await search.pick(row));
    },
  };
}
