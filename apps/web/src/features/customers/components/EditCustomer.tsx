// Edit customer in the customer's panel (B620): name, company,
// phone, email, address and their properties. State: ../hooks/use-edit-customer.ts.
import {
  CUSTOMER_ADDRESS_MAX,
  CUSTOMER_NAME_MAX,
  CUSTOMER_PROPERTIES_MAX,
  type CustomerCard,
  type CustomerTextField,
  EMPTY_PROPERTY,
  type PropertyForm,
} from "@jovi/shared";
import {
  Button,
  Drawer,
  DrawerFields,
  DrawerNote,
  DrawerSection,
  Input,
  PhoneInput,
  TextLink,
} from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { AddressField, Banner } from "../../ui";
import { nameText } from "../customers";
import { type EditCustomerView, useEditCustomer } from "../hooks/use-edit-customer";

/** An address with suggestions; none for a saved or picked one, or with no `canSuggest`. */
function EditAddress({
  edit,
  path,
  label,
  value,
  canSuggest,
  onType,
}: {
  edit: EditCustomerView;
  path: "lastAddress" | `properties.${number}.address`;
  label: string;
  value: string;
  canSuggest: boolean;
  onType: (address: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const { lastAddress, properties } = edit.saved;
  const isSaved = value === lastAddress || properties.some(({ address }) => address === value);
  return (
    <AddressField
      name={path}
      data-field={path}
      label={label}
      maxLength={CUSTOMER_ADDRESS_MAX}
      businessId={edit.businessId}
      value={value}
      isKnown={!canSuggest || isSaved || value === picked}
      onType={onType}
      onPick={({ text }) => {
        setPicked(text);
        onType(text);
      }}
      error={edit.problems[path]}
      errorPath={path}
    />
  );
}

function PropertyRow({
  edit,
  at,
  canSuggest,
}: {
  edit: EditCustomerView;
  at: number;
  canSuggest: boolean;
}) {
  const { properties } = edit.form;
  const { label = "", address = "" } = properties[at] ?? {};
  const number = at + 1;
  const type = (part: keyof PropertyForm, typed: string) =>
    edit.change(
      { properties: properties.map((row, one) => (one === at ? { ...row, [part]: typed } : row)) },
      `properties.${at}.${part}`,
    );
  return (
    <DrawerFields>
      <Input
        name={`properties.${at}.label`}
        data-field={`properties.${at}.label`}
        label={t("customers.edit.propertyName", { number })}
        autoComplete="off"
        maxLength={CUSTOMER_NAME_MAX}
        value={label}
        onChange={(event) => type("label", event.target.value)}
        error={edit.problems[`properties.${at}.label`]}
      />
      <EditAddress
        edit={edit}
        path={`properties.${at}.address`}
        label={t("customers.edit.propertyAddress", { number })}
        value={address}
        canSuggest={canSuggest}
        onType={(typed) => type("address", typed)}
      />
      <TextLink
        align="start"
        onClick={() =>
          edit.setProperties(
            properties.filter((_, one) => one !== at),
            at > 0 ? `properties.${at - 1}.label` : "lastAddress",
          )
        }
      >
        {t("customers.edit.removeProperty", { number })}
      </TextLink>
    </DrawerFields>
  );
}

function Properties({ edit, canSuggest }: { edit: EditCustomerView; canSuggest: boolean }) {
  const { properties } = edit.form;
  const { length } = properties;
  return (
    <DrawerSection title={t("customers.properties")}>
      <DrawerFields>
        {length === 0 ? <DrawerNote>{t("customers.edit.propertiesHint")}</DrawerNote> : null}
        {properties.map((_, at) => {
          // Properties have no id: every field is controlled, so the place will do.
          const place = `property ${at + 1} of ${length}`;
          return <PropertyRow key={place} edit={edit} at={at} canSuggest={canSuggest} />;
        })}
        {edit.problems.properties ? (
          <DrawerNote role="alert">{edit.problems.properties}</DrawerNote>
        ) : null}
        <Button
          variant="secondary"
          size="sm"
          icon="plus"
          disabled={length >= CUSTOMER_PROPERTIES_MAX}
          onClick={() =>
            edit.setProperties([...properties, EMPTY_PROPERTY], `properties.${length}.label`)
          }
        >
          {t("customers.edit.addProperty")}
        </Button>
      </DrawerFields>
    </DrawerSection>
  );
}

function Fields({ edit, canSuggest }: { edit: EditCustomerView; canSuggest: boolean }) {
  const { form, problems, change } = edit;
  const field = (path: CustomerTextField) => ({
    name: path,
    "data-field": path,
    autoComplete: "off",
    value: form[path],
    error: problems[path],
    errorPath: path,
  });
  return (
    <DrawerSection>
      <DrawerFields>
        <Input
          {...field("name")}
          label={t("customers.edit.name")}
          maxLength={CUSTOMER_NAME_MAX}
          onChange={(event) => change({ name: event.target.value }, "name")}
        />
        <Input
          {...field("company")}
          label={t("customers.company")}
          maxLength={CUSTOMER_NAME_MAX}
          onChange={(event) => change({ company: event.target.value }, "company")}
        />
        <PhoneInput
          {...field("phone")}
          label={t("jobs.panel.phone")}
          onValueChange={(phone) => change({ phone }, "phone")}
        />
        <Input
          {...field("email")}
          label={t("customers.email")}
          inputMode="email"
          onChange={(event) => change({ email: event.target.value }, "email")}
        />
        <EditAddress
          edit={edit}
          path="lastAddress"
          label={t("jobs.panel.address")}
          value={form.lastAddress}
          canSuggest={canSuggest}
          onType={(lastAddress) => change({ lastAddress }, "lastAddress")}
        />
      </DrawerFields>
    </DrawerSection>
  );
}

export function EditCustomer({
  customer,
  canSuggest,
  returnTo,
  onDone,
  onClose,
}: {
  customer: CustomerCard;
  /** Suggestions need `job.create` (the API decides). */
  canSuggest: boolean;
  returnTo?: (() => HTMLElement | null) | undefined;
  /** Saved, or nothing to save: back to the customer. */
  onDone: () => void;
  onClose: () => void;
}) {
  const edit = useEditCustomer(customer, onDone);
  const back = () => edit.leave(onDone);
  return (
    <Drawer
      open
      modal
      subject={`${customer.id} edit`}
      title={t("customers.edit.title")}
      back={{ label: nameText(customer), onBack: back, disabled: edit.isSending }}
      closeLabel={t("ui.close")}
      returnTo={returnTo}
      onOpenChange={(open) => {
        if (!open) edit.leave(onClose);
      }}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={back} disabled={edit.isSending}>
            {t("customers.edit.cancel")}
          </Button>
          <Button
            size="sm"
            onClick={edit.save}
            loading={edit.isSending}
            loadingLabel={t("working.saving")}
          >
            {t("customers.edit.save")}
          </Button>
        </>
      }
    >
      <div ref={edit.root}>
        {edit.failed ? <Banner type="warning" title={edit.failed} body="" /> : null}
        <Fields edit={edit} canSuggest={canSuggest} />
        <Properties edit={edit} canSuggest={canSuggest} />
      </div>
    </Drawer>
  );
}
