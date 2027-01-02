// Phone, Name and Address of New job and Add a job, as one card (design/v4/new-job-any-order/phone.png). New job
// also brings the customers who fit what is typed; a tech's Add a job never learns whom the business knows.
import {
  type CustomerListItem,
  customerAddresses,
  isLastAddress,
  isOddPhone,
  type KnownAddress,
  lacksStreetNumber,
} from "@jovi/shared";
import { FormNote, GroupCard, InputRow, ListRow, RowButton, space } from "@jovi/ui";
import {
  type ComponentRef,
  type ReactElement,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { StyleSheet, type TextInput, View } from "react-native";
import { t } from "../../../i18n";
import type { AddressRow } from "../address-suggest";
import { customerNote } from "../customer-chip";
import { customerTitle, matchLine, phoneFieldText } from "../customer-search";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";

type Fields = Pick<
  NewJobForm,
  "errors" | "customer" | "addresses" | "typePhone" | "typeStreet" | "update"
>;
/** New job's part that finds customers. */
type Finder = Pick<
  NewJobForm,
  "matches" | "pickCustomer" | "clearCustomer" | "isNewCustomer" | "canSeeCustomers"
>;

/** A field that can take the keyboard. */
export type FieldRef = ComponentRef<typeof TextInput>;

/** To bring the keyboard to a field from the main button. */
export interface CustomerFields {
  phone: RefObject<FieldRef | null>;
  address: RefObject<FieldRef | null>;
}

export function CustomerRows({
  form,
  draft,
  finder,
  fields,
}: {
  form: Fields;
  draft: NewJobDraft;
  finder?: Finder;
  fields?: CustomerFields;
}) {
  const { errors, customer } = form;
  const name = useRef<FieldRef>(null);
  const isNew = finder?.isNewCustomer === true;
  const isNameEmpty = draft.customerName === "";
  // A phone's number pad has no Next key: a new customer's full number goes on to the name.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the number turns out to be new
  useEffect(() => {
    if (isNew && isNameEmpty) name.current?.focus();
  }, [isNew]);
  const change = () => {
    finder?.clearCustomer();
    fields?.phone.current?.focus();
  };
  const note = customer ? customerNote(customer) : isNew ? t("newJob.newCustomer") : undefined;
  const canFind = finder?.canSeeCustomers === true;
  const hints = nobodyHints(finder);
  return (
    <GroupCard>
      <InputRow
        ref={fields?.phone}
        icon="phone"
        label={t("newJob.phone")}
        placeholder={t(canFind ? "newJob.phone.placeholder" : "newJob.phone.placeholderFull")}
        value={draft.phone}
        onChangeText={(text) => form.typePhone(phoneFieldText(text))}
        hint={isOddPhone(draft.phone) ? t("newJob.phone.odd") : hints.phone}
        error={errors.phone}
        end={
          customer && finder ? (
            <RowButton onPress={change}>{t("newJob.change")}</RowButton>
          ) : undefined
        }
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        ltr
      />
      <InputRow
        ref={name}
        icon="user"
        label={t("newJob.name")}
        labelNote={note}
        placeholder={canFind ? t("newJob.name.placeholder") : undefined}
        value={draft.customerName}
        onChangeText={(value) => form.update("customerName", value)}
        hint={hints.name}
        error={errors.customerName}
        textContentType="name"
        autoCapitalize="words"
      />
      {finder && finder.matches.by !== "address" ? matchRows(finder) : null}
      {addressParts({ form, draft, input: fields?.address })}
      {finder?.matches.by === "address" ? matchRows(finder) : null}
    </GroupCard>
  );
}

/** What to do when nobody fits, under the field that was typed in. */
function nobodyHints(finder: Finder | undefined): { phone?: string; name?: string } {
  if (!finder?.matches.isNobody) return {};
  const { by } = finder.matches;
  if (by === "phone") return { phone: t("newJob.match.nobodyPhone") };
  return by === "name" ? { name: t("newJob.match.nobodyName") } : {};
}

/** Rows of the card, so each gets its line: no component around them. */
function matchRows({ matches, pickCustomer }: Finder): ReactElement[] {
  const rows = matches.shown.map((customer: CustomerListItem) => (
    <ListRow
      key={customer.id}
      title={customerTitle(customer)}
      line={matchLine(customer)}
      picked={false}
      isFound
      onPress={() => pickCustomer(customer)}
    />
  ));
  if (matches.more === 0) return rows;
  return [
    ...rows,
    <View key="more" style={styles.note}>
      <FormNote>{t("newJob.match.more", { count: matches.more })}</FormNote>
    </View>,
  ];
}

const AddressInput = ({
  form,
  draft,
  input,
  isAsked,
  onFocusChange,
  isFocused,
}: AddressProps & {
  /** Several to pick from, under it. */
  isAsked: boolean;
  isFocused: boolean;
  onFocusChange: (isFocused: boolean) => void;
}) => {
  const { errors, customer, addresses } = form;
  const isTown = (!isFocused || draft.picked !== null) && lacksStreetNumber(draft.street);
  return (
    <InputRow
      ref={input}
      icon="map"
      label={t("newJob.address")}
      placeholder={t(isAsked ? "newJob.address.which" : "newJob.address.placeholder")}
      value={draft.street}
      onChangeText={form.typeStreet}
      onFocus={() => {
        onFocusChange(true);
        addresses.resume(draft, customer);
      }}
      onBlur={() => onFocusChange(false)}
      {...(addresses.trouble && { hint: t(`newJob.address.${addresses.trouble}`) })}
      {...(isTown && { hint: t("newJob.address.noNumber") })}
      {...(isLastAddress(draft.street, customer) && { hint: t("newJob.address.lastUsed") })}
      error={errors.address}
      textContentType="fullStreetAddress"
    />
  );
};

interface AddressProps {
  form: Fields;
  draft: NewJobDraft;
  input: RefObject<FieldRef | null> | undefined;
}

/** One key for the field and what is under it, so typing in it never draws it anew. */
const addressParts = (props: AddressProps): ReactElement => <Address key="address" {...props} />;

function Address(props: AddressProps) {
  const { addresses, customer } = props.form;
  const [isFocused, setFocused] = useState(false);
  const known = customerAddresses(customer);
  const isAsked = props.draft.street === "" && known.length > 1;
  // Their other addresses show while the field is in use; one that is filled in stays quiet.
  const rows = isAsked
    ? known.map(knownRow)
    : addresses.rows.filter((row) => row.kind === "suggestion" || isFocused).map(foundRow);
  return (
    <View>
      <AddressInput {...props} isAsked={isAsked} isFocused={isFocused} onFocusChange={setFocused} />
      {rows.map(({ key, title, line, row }) => (
        <ListRow
          key={key}
          title={title}
          {...(line && { line })}
          picked={false}
          isFound
          onPress={() => void addresses.pick(row)}
        />
      ))}
    </View>
  );
}

interface AddressChoice {
  key: string;
  title: string;
  line: string | null;
  row: AddressRow;
}

const knownRow = ({ label, address, isLast }: KnownAddress): AddressChoice => ({
  key: address,
  title: label ?? address,
  line: [label && address, isLast && t("newJob.address.lastUsed")]
    .filter((part) => part)
    .join(t("newJob.match.between")),
  row: { kind: "property", text: address, label },
});

function foundRow(row: AddressRow): AddressChoice {
  if (row.kind === "suggestion") {
    return { key: row.placeId, title: row.mainText, line: row.secondaryText, row };
  }
  const line =
    row.kind === "past"
      ? t("newJob.address.lastUsed")
      : (row.label ?? t("newJob.address.property"));
  return { key: `${row.kind} ${line} ${row.text}`, title: row.text, line, row };
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: space.lg, paddingVertical: space.md },
});
