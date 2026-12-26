// Phone, Name and Address of New job and Add a job. A known number fills the other two, and its line takes the name.
import { isLastAddress, isOddPhone, lacksStreetNumber } from "@jovi/shared";
import { Input, PhoneInput, TextLink } from "@jovi/ui";
import { type ReactNode, useState } from "react";
import { t } from "../../../i18n";
import { customerChipText, showsName } from "../customer-chip";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { AddressSuggestions } from "./AddressSuggestions";

type Fields = Pick<
  NewJobForm,
  "errors" | "customer" | "addresses" | "typePhone" | "typeStreet" | "update"
>;

export function CustomerRows({
  form,
  draft,
  warning,
}: {
  form: Fields;
  draft: NewJobDraft;
  /** Under Phone: what the API said about this number. */
  warning: ReactNode;
}) {
  const { errors, customer, addresses } = form;
  const [isNameKept, setNameKept] = useState(false);
  const [isAddressLeft, setAddressLeft] = useState(true);
  const isTown = (isAddressLeft || draft.picked !== null) && lacksStreetNumber(draft.street);
  const keepName = () => setNameKept(true);
  const isNameShown =
    showsName({ name: draft.customerName, customer, isKeptOpen: isNameKept }) ||
    errors.customerName !== undefined;
  return (
    <>
      <PhoneInput
        label={t("newJob.phone")}
        value={draft.phone}
        onChangeText={form.typePhone}
        {...(isOddPhone(draft.phone) && { hint: t("newJob.phone.odd") })}
        {...(customer && { hint: customerChipText(customer) })}
        hintEnd={
          isNameShown ? undefined : <TextLink onPress={keepName}>{t("newJob.changeName")}</TextLink>
        }
        error={errors.phone}
        textContentType="telephoneNumber"
      />
      {warning}
      {isNameShown ? (
        <Input
          label={t("newJob.name")}
          value={draft.customerName}
          // Kept from the first touch: a late lookup must not take the field away under the finger.
          onFocus={keepName}
          onChangeText={(value) => form.update("customerName", value)}
          error={errors.customerName}
          textContentType="name"
        />
      ) : null}
      <Input
        label={t("newJob.address")}
        value={draft.street}
        onChangeText={form.typeStreet}
        onFocus={() => setAddressLeft(false)}
        onBlur={() => setAddressLeft(true)}
        {...(addresses.isOff && { hint: t("newJob.address.off") })}
        {...(isTown && { hint: t("newJob.address.noNumber") })}
        {...(isLastAddress(draft.street, customer) && { hint: t("newJob.address.lastUsed") })}
        error={errors.address}
        textContentType="fullStreetAddress"
      />
      <AddressSuggestions rows={addresses.rows} onPick={(row) => void addresses.pick(row)} />
    </>
  );
}
