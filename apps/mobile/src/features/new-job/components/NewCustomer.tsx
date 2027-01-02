// A tech's Add a job in the new look (B907, design/v4/servlex-look/1-smart-fields.webp): phone, name and address, and
// the addresses that fit under them. It finds nobody. `useAddress` is New job's too.
import {
  customerAddresses,
  isLastAddress,
  isOddPhone,
  lacksStreetNumber,
  placeSearchText,
} from "@jovi/shared";
import { DropList, FieldBox, ListRow, space } from "@jovi/ui";
import { type ReactNode, type RefObject, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { AddressRow } from "../address-suggest";
import { phoneFieldText } from "../customer-search";
import { lookupPhone, type NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import type { FieldRef } from "./CustomerRows";

type Fields = Pick<
  NewJobForm,
  "errors" | "customer" | "addresses" | "typePhone" | "typeStreet" | "update"
>;

export function NewCustomer({ form, draft }: { form: Fields; draft: NewJobDraft }) {
  const { errors } = form;
  const isNamed = draft.customerName !== "";
  const isBlank = draft.phone === "" && !isNamed && draft.street === "";
  const address = useAddress({ form, draft, input: undefined });
  return (
    <View style={styles.part}>
      <FieldBox
        isStart={isBlank}
        isDone={lookupPhone(draft.phone) !== null}
        icon="phone"
        label={t("newJob.phone")}
        placeholder={t("newJob.phone.placeholderFull")}
        value={draft.phone}
        onChangeText={(text) => form.typePhone(phoneFieldText(text))}
        hint={isOddPhone(draft.phone) ? t("newJob.phone.odd") : undefined}
        error={errors.phone}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        ltr
      />
      <FieldBox
        isDone={isNamed}
        icon="user"
        label={t("newJob.name")}
        placeholder={t("newJob.name.placeholder")}
        value={draft.customerName}
        onChangeText={(value) => form.update("customerName", value)}
        error={errors.customerName}
        textContentType="name"
        autoCapitalize="words"
      />
      <FieldBox
        {...address.row}
        icon="map"
        placeholder={t(address.isAsked ? "newJob.address.which" : "newJob.address.placeholder")}
        hint={address.hint}
        isDone={address.isDone}
      />
      {address.list}
    </View>
  );
}

type AddressProps = {
  form: Fields;
  draft: NewJobDraft;
  input: RefObject<FieldRef | null> | undefined;
  /** The customers at this street, over the addresses: one list, so neither hides the other. */
  found?: { rows: ReactNode; onNobody: () => void } | null;
  /** Under a row of a FieldGroup. */
  isInGroup?: boolean;
};

/** The list under the address is open: nothing else is asked until one is picked. */
export const isPickingAddress = ({ addresses }: Pick<Fields, "addresses">): boolean =>
  addresses.rows.some(({ kind }) => kind === "suggestion");

/** What is known of the address says more than why the search found none. */
function addressHint({
  trouble,
  isTown,
  isLast,
}: {
  trouble: Fields["addresses"]["trouble"];
  isTown: boolean;
  isLast: boolean;
}) {
  if (isLast) return t("newJob.address.lastUsed");
  if (isTown) return t("newJob.address.noNumber");
  return trouble ? t(`newJob.address.${trouble}`) : undefined;
}

/** What the field takes, and the list under it: each look draws its own field. */
export function useAddress({ form, draft, input, found = null, isInGroup = false }: AddressProps) {
  const { errors, customer, addresses } = form;
  const [isFocused, setFocused] = useState(false);
  const known = customerAddresses(customer);
  const isAsked = draft.street === "" && known.length > 1;
  const isTown = (!isFocused || draft.picked !== null) && lacksStreetNumber(draft.street);
  const hint = addressHint({
    trouble: addresses.trouble,
    isTown,
    // In a group the one line under it says more of them than this.
    isLast: !isInGroup && isLastAddress(draft.street, customer),
  });
  const rows: AddressRow[] = isAsked
    ? known.map(({ address, label, isLast }) =>
        isLast ? { kind: "past", text: address } : { kind: "property", text: address, label },
      )
    : addresses.rows.filter((row) => row.kind === "suggestion" || isFocused);
  const keepAsTyped = () => {
    addresses.close();
    found?.onNobody();
    Keyboard.dismiss();
  };
  return {
    /** They have several, and one is still to be picked. */
    isAsked,
    isDone: draft.street !== "" && !isTown && rows.length === 0,
    hint,
    row: {
      ref: input,
      label: t("newJob.address"),
      value: draft.street,
      onChangeText: form.typeStreet,
      onFocus: () => {
        setFocused(true);
        addresses.resume(draft, customer);
      },
      onBlur: () => setFocused(false),
      error: errors.address,
      textContentType: "fullStreetAddress" as const,
    },
    list:
      rows.length === 0 && !found ? null : (
        <DropList key="addresses" isInGroup={isInGroup}>
          {found?.rows}
          {rows.map((row) => (
            <ListRow
              key={row.kind === "suggestion" ? row.placeId : `${row.kind} ${row.text}`}
              icon="map"
              {...addressWords(row)}
              typed={placeSearchText(draft.street)}
              picked={false}
              isFound
              onPress={() => void addresses.pick(row)}
            />
          ))}
          {isPickingAddress(form) || found ? (
            <ListRow
              title={t("newJob.address.asTyped")}
              line={draft.street}
              picked={false}
              isFound
              onPress={keepAsTyped}
            />
          ) : null}
        </DropList>
      ),
  };
}

/** The street over its town; one the business knows says what it is. */
function addressWords(row: AddressRow): { title: string; line?: string } {
  if (row.kind === "suggestion") {
    return { title: row.mainText, ...(row.secondaryText && { line: row.secondaryText }) };
  }
  if (row.kind === "past") return { title: row.text, line: t("newJob.address.lastUsed") };
  return { title: row.text, line: row.label ?? t("newJob.address.property") };
}

const styles = StyleSheet.create({
  // Over the rest of the page, for the lists that lie on it.
  part: { gap: space.sm, zIndex: 1 },
});
