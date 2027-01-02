// Someone new in the new look (B907, design/v4/servlex-look/1-smart-fields.webp): phone, name and address in one
// card, and the addresses that fit in another under it. Also a tech's Add a job, which finds nobody.
import {
  customerAddresses,
  isLastAddress,
  isOddPhone,
  lacksStreetNumber,
  placeSearchText,
} from "@jovi/shared";
import { GroupCard, InputRow, ListRow, space, TextLink } from "@jovi/ui";
import { type RefObject, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { AddressRow } from "../address-suggest";
import { phoneFieldText } from "../customer-search";
import type { NewJobDraft } from "../form";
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
  hasFocus = false,
  onSearch = null,
}: {
  form: Fields;
  draft: NewJobDraft;
  fields?: CustomerFields;
  /** The first empty field takes the keyboard. */
  hasFocus?: boolean;
  /** Back to the search; null: there is none. */
  onSearch?: (() => void) | null;
}) {
  const { errors } = form;
  // As the fields came: a letter typed later must not move the keyboard.
  const [first] = useState(() =>
    !hasFocus ? null : draft.phone === "" ? "phone" : draft.customerName === "" ? "name" : null,
  );
  const address = useAddress({ form, draft, input: fields?.address });
  return (
    <View style={styles.part}>
      <GroupCard>
        <InputRow
          ref={fields?.phone}
          icon="phone"
          label={t("newJob.phone")}
          placeholder={t("newJob.phone.placeholderFull")}
          value={draft.phone}
          onChangeText={(text) => form.typePhone(phoneFieldText(text))}
          hint={isOddPhone(draft.phone) ? t("newJob.phone.odd") : undefined}
          error={errors.phone}
          autoFocus={first === "phone"}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          ltr
        />
        <InputRow
          icon="user"
          label={t("newJob.name")}
          placeholder={t("newJob.name.placeholder")}
          value={draft.customerName}
          onChangeText={(value) => form.update("customerName", value)}
          error={errors.customerName}
          autoFocus={first === "name"}
          textContentType="name"
          autoCapitalize="words"
        />
        {address.field}
      </GroupCard>
      {address.list}
      {onSearch && !isPickingAddress(form) ? (
        <View style={styles.start}>
          <TextLink onPress={onSearch}>{t("newJob.find.search")}</TextLink>
        </View>
      ) : null}
    </View>
  );
}

type AddressProps = {
  form: Fields;
  draft: NewJobDraft;
  input: RefObject<FieldRef | null> | undefined;
};

/** The address alone: of a customer who has several, or gets another one. */
export function AddressCard(props: AddressProps) {
  const { field, list } = useAddress(props);
  return (
    <View style={styles.part}>
      <GroupCard>{field}</GroupCard>
      {list}
    </View>
  );
}

/** The list under the address is open: nothing else is asked until one is picked. */
export const isPickingAddress = ({ addresses }: Pick<Fields, "addresses">): boolean =>
  addresses.rows.some(({ kind }) => kind === "suggestion");

/** The field and the list under it. Two parts, as they stand in two cards. */
function useAddress({ form, draft, input }: AddressProps) {
  const { errors, customer, addresses } = form;
  const [isFocused, setFocused] = useState(false);
  const known = customerAddresses(customer);
  const isAsked = draft.street === "" && known.length > 1;
  const isTown = (!isFocused || draft.picked !== null) && lacksStreetNumber(draft.street);
  const hint = isLastAddress(draft.street, customer)
    ? t("newJob.address.lastUsed")
    : isTown
      ? t("newJob.address.noNumber")
      : addresses.trouble
        ? t(`newJob.address.${addresses.trouble}`)
        : undefined;
  const rows: AddressRow[] = isAsked
    ? known.map(({ address, label, isLast }) =>
        isLast ? { kind: "past", text: address } : { kind: "property", text: address, label },
      )
    : addresses.rows.filter((row) => row.kind === "suggestion" || isFocused);
  const keepAsTyped = () => {
    addresses.close();
    Keyboard.dismiss();
  };
  return {
    field: (
      <InputRow
        key="address"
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
        textContentType="fullStreetAddress"
      />
    ),
    list:
      rows.length === 0 ? null : (
        <GroupCard>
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
          {isPickingAddress(form) ? (
            <ListRow
              title={t("newJob.address.asTyped")}
              line={draft.street}
              picked={false}
              isFound
              onPress={keepAsTyped}
            />
          ) : null}
        </GroupCard>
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
  part: { gap: space.md },
  start: { alignSelf: "flex-start", paddingHorizontal: space.xs },
});
