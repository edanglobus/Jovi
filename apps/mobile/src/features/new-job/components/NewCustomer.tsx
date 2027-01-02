// Someone new in the new look (B907, design/v4/servlex-look/1-smart-fields.webp): phone, name and address in one
// card, and the addresses that fit in another under it. Also a tech's Add a job, which finds nobody.
import {
  customerAddresses,
  isLastAddress,
  isOddPhone,
  lacksStreetNumber,
  placeSearchText,
} from "@jovi/shared";
import { DropList, FieldBox, ListRow, space } from "@jovi/ui";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { AddressRow } from "../address-suggest";
import { phoneFieldText } from "../customer-search";
import { lookupPhone, type NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import type { CustomerFields, FieldRef } from "./CustomerRows";

type Fields = Pick<
  NewJobForm,
  "errors" | "customer" | "addresses" | "typePhone" | "typeStreet" | "update"
>;

export function NewCustomer({
  form,
  draft,
  fields,
  isAsked = false,
  found = null,
}: {
  form: Fields;
  draft: NewJobDraft;
  fields?: CustomerFields;
  /** They are new: the keyboard goes on to what is still to be said. */
  isAsked?: boolean;
  /** The customers to pick from, under the field they were found by. */
  found?: { by: "phone" | "name" | "address"; rows: ReactNode; onNobody: () => void } | null;
}) {
  const { errors } = form;
  const name = useRef<FieldRef>(null);
  const isWhole = lookupPhone(draft.phone) !== null;
  const isNamed = draft.customerName !== "";
  const isBlank = draft.phone === "" && !isNamed && draft.street === "";
  const under = (field: "phone" | "name") =>
    found?.by === field ? <DropList>{found.rows}</DropList> : null;
  // A phone's number pad has no Next key.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only once they turn out to be new
  useEffect(() => {
    if (!isAsked) return;
    if (!isWhole) fields?.phone.current?.focus();
    else if (!isNamed) name.current?.focus();
    else if (draft.street === "") fields?.address.current?.focus();
  }, [isAsked]);
  const address = useAddress({
    form,
    draft,
    input: fields?.address,
    found: found?.by === "address" ? found : null,
  });
  return (
    <View style={styles.part}>
      <FieldBox
        ref={fields?.phone}
        isStart={isBlank}
        isDone={isWhole}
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
      {under("phone")}
      <FieldBox
        ref={name}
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
      {under("name")}
      {address.field}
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
};

/** The address alone: of a customer who has several, or gets another one. */
export function AddressCard(props: AddressProps) {
  const { field, list } = useAddress(props);
  return (
    <View style={styles.part}>
      {field}
      {list}
    </View>
  );
}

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

/** The field and the list under it. Two parts, as they stand in two cards. */
function useAddress({ form, draft, input, found = null }: AddressProps) {
  const { errors, customer, addresses } = form;
  const [isFocused, setFocused] = useState(false);
  const known = customerAddresses(customer);
  const isAsked = draft.street === "" && known.length > 1;
  const isTown = (!isFocused || draft.picked !== null) && lacksStreetNumber(draft.street);
  const hint = addressHint({
    trouble: addresses.trouble,
    isTown,
    isLast: isLastAddress(draft.street, customer),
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
    field: (
      <FieldBox
        ref={input}
        icon="map"
        label={t("newJob.address")}
        placeholder={t(isAsked ? "newJob.address.which" : "newJob.address.placeholder")}
        value={draft.street}
        onChangeText={form.typeStreet}
        onFocus={() => {
          setFocused(true);
          addresses.resume(draft, customer);
        }}
        onBlur={() => setFocused(false)}
        hint={hint}
        error={errors.address}
        isDone={draft.street !== "" && !isTown && rows.length === 0}
        textContentType="fullStreetAddress"
      />
    ),
    list:
      rows.length === 0 && !found ? null : (
        <DropList>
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
