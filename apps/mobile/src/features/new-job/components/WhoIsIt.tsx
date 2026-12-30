// Who the job is for in the new look (B907, design/v4/servlex-look/1-smart-fields.webp): one search for a phone, a
// name or an address, then a card with what the business knows. Someone new gets the three fields.
import { fieldOfTyped } from "@jovi/shared";
import { FormNote, GroupCard, Input, ListRow, space, TextLink } from "@jovi/ui";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { AddressRow } from "../address-suggest";
import { customerNote } from "../customer-chip";
import { customerTitle, findLine, latestThatFit, phoneFieldText } from "../customer-search";
import { type NewJobDraft, withStreet } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import type { CustomerFields } from "./CustomerRows";
import { AddressCard, isPickingAddress, NewCustomer } from "./NewCustomer";

type Props = { form: NewJobForm; draft: NewJobDraft; fields: CustomerFields };

/** A number from abroad can be whole before it is typed to its end, so the fields wait for a pause. */
const PAUSE_MS = 1200;

/** Which part shows: the search, the three fields, or the card of who was found. */
export function useWhoPart(form: NewJobForm) {
  const { draft, customer, canSeeCustomers, isNewCustomer, isLookingUp } = form;
  const [isNew, setNew] = useState(false);
  const typed = [draft?.phone, draft?.customerName, draft?.street].filter(Boolean);
  // Picked in the search, or kept from before: the card stands before the rest of them is read.
  const isExpected = !isNew && isLookingUp && Boolean(draft?.customerName);
  const isKnown = Boolean(customer?.name) || isExpected;
  // Theirs are read by the number: without a name the card would have nothing to say. The search fills one field,
  // so with two there is somebody it does not know.
  const hasNobody = !isKnown && (isNewCustomer || customer !== null || typed.length > 1);
  const isAbroad = draft?.phone.startsWith("+") === true;
  useEffect(() => {
    if (!hasNobody) return;
    const timer = setTimeout(() => setNew(true), isAbroad ? PAUSE_MS : 0);
    return () => clearTimeout(timer);
  }, [hasNobody, isAbroad]);
  const isFields = isNew || !canSeeCustomers || typed.length > 1;
  return {
    part: isKnown ? ("known" as const) : isFields ? ("fields" as const) : ("find" as const),
    /** The fields came after the search, so the first empty one takes the keyboard. */
    isAsked: isNew,
    search: () => {
      // Suggestions left open would keep the rest of the next customer's job closed.
      form.addresses.close();
      form.clearCustomer();
      form.edit((current) => withStreet(current, ""), ["address"]);
      setNew(false);
    },
    goToFields: () => setNew(true),
  };
}

export type WhoPart = ReturnType<typeof useWhoPart>;

export function WhoIsIt({ form, draft, fields, who }: Props & { who: WhoPart }) {
  if (who.part === "find") return <Search form={form} draft={draft} onNew={who.goToFields} />;
  if (who.part === "known") {
    return <Known form={form} draft={draft} fields={fields} onChange={who.search} />;
  }
  return (
    <NewCustomer
      form={form}
      draft={draft}
      fields={fields}
      hasFocus={who.isAsked}
      onSearch={form.canSeeCustomers ? who.search : null}
    />
  );
}

function Search({ form, draft, onNew }: Omit<Props, "fields"> & { onNew: () => void }) {
  const { latest, matches, errors } = form;
  // What is typed in the one search is always in one of the three fields.
  const typed = draft.phone || draft.customerName || draft.street;
  // With nothing typed the address tells them apart best.
  const field = typed === "" ? "name" : fieldOfTyped(typed);
  const isAsked = matches.by !== null;
  const found = isAsked ? matches.shown : latestThatFit(latest, typed);
  const type = (text: string) => {
    const next = fieldOfTyped(text);
    // The space after a house number stays: "64 Elm St" is a number until its first letter.
    const phone = text.endsWith(" ") ? text : phoneFieldText(text);
    form.typePhone(next === "phone" ? phone : "");
    form.edit((current) => ({
      ...withStreet(current, next === "address" ? text : ""),
      customerName: next === "name" ? text : "",
    }));
  };
  const goOn = () => {
    // Suggestions for the street that is already typed.
    if (draft.street) form.typeStreet(draft.street);
    onNew();
  };
  return (
    <View style={styles.part}>
      <Input
        label={t("newJob.find.label")}
        hideLabel
        isMain
        icon="search"
        placeholder={t("newJob.find.placeholder")}
        value={typed}
        onChangeText={type}
        {...(errors.phone && { error: errors.phone })}
        autoCorrect={false}
        autoComplete="off"
        autoCapitalize="words"
      />
      <GroupCard title={typed === "" && latest.length > 0 ? t("newJob.lately") : undefined}>
        {found.map((one) => (
          <ListRow
            key={one.id}
            title={customerTitle(one)}
            line={findLine(one, field)}
            typed={typed}
            picked={false}
            isFound
            onPress={() => form.pickCustomer(one)}
          />
        ))}
        {typed !== "" || latest.length === 0 ? (
          <ListRow
            icon="plus"
            title={t("newJob.find.new")}
            {...(typed !== "" && { line: typed })}
            picked={false}
            isFound
            onPress={goOn}
          />
        ) : null}
      </GroupCard>
      {matches.more > 0 ? (
        <FormNote>{t("newJob.match.more", { count: matches.more })}</FormNote>
      ) : null}
    </View>
  );
}

function Known({ form, draft, fields, onChange }: Props & { onChange: () => void }) {
  const { customer, errors, addresses } = form;
  const [isChanging, setChanging] = useState(false);
  // None filled in means several to pick from, and a problem is said at the field.
  const isField =
    isChanging ||
    errors.address !== undefined ||
    isPickingAddress(form) ||
    (customer !== null && draft.street === "");
  // Once touched it stays a field: it must not go away under the person's hands.
  const kept = {
    ...form,
    typeStreet: (text: string) => {
      setChanging(true);
      form.typeStreet(text);
    },
    addresses: {
      ...addresses,
      pick: (row: AddressRow) => {
        setChanging(true);
        return addresses.pick(row);
      },
    },
  };
  return (
    <View style={styles.part}>
      <GroupCard>
        <ListRow
          title={draft.customerName}
          line={draft.phone}
          end={
            <TextLink aria-label={t("newJob.find.changeCustomer")} onPress={onChange}>
              {t("newJob.change")}
            </TextLink>
          }
        />
        {isField || draft.street === "" ? null : (
          <ListRow
            title={draft.street}
            end={
              <TextLink
                aria-label={t("newJob.find.changeAddress")}
                onPress={() => setChanging(true)}
              >
                {t("newJob.change")}
              </TextLink>
            }
          />
        )}
      </GroupCard>
      {customer ? (
        <View style={styles.note}>
          <FormNote>
            {customer.pastJobCount === 0 ? t("newJob.found.new") : customerNote(customer)}
          </FormNote>
        </View>
      ) : null}
      {isField ? <AddressCard form={kept} draft={draft} input={fields.address} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: space.md },
  note: { paddingHorizontal: space.xs },
});
