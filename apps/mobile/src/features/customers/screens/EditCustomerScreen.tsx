// The Edit sheet of one customer (B507, B620): name, company, phone, email, address and properties.
// What is sent and what an answer means is shared: customerEditAsk. With no customer.edit in this business nothing is asked.
import {
  CUSTOMER_ADDRESS_MAX,
  CUSTOMER_NAME_MAX,
  type CustomerCard,
  type CustomerTextField,
} from "@jovi/shared";
import { Button, FieldCard, FormNote, Input, NewGroups, PhoneInput, SheetPage } from "@jovi/ui";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { api, useSignedIn } from "../../auth";
import { backOr } from "../../shell";
import { CustomersNote } from "../components/CustomersNote";
import { PropertyFields } from "../components/PropertyFields";
import { customersScreenState, mayIn } from "../customers";
import { customerCardOptions, heldAnswer } from "../customers-read";
import { useEditCustomer } from "../hooks/use-edit-customer";
import { customersRoute } from "../routes";

type Ids = { businessId: string; customerId: string };

export function EditCustomerScreen({ businessId, customerId }: Ids) {
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? {};
  // The answer is the whole customer, so it needs customer.view too.
  const canEdit =
    mayIn(businesses, businessId, "customer.edit") &&
    mayIn(businesses, businessId, "customer.view");
  if (!signedIn || !canEdit) return <Refused />;
  return <Opened key={signedIn.userId} businessId={businessId} customerId={customerId} />;
}

const closeSheet = () => backOr(customersRoute);

function Sheet({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const sheet = (
    <SheetPage
      title={t("customers.edit.title")}
      action={{ label: t("newJob.cancel"), onPress: closeSheet }}
      footer={footer}
      bottomInset={bottom}
    >
      {children}
    </SheetPage>
  );
  return useIsNewLook() ? <NewGroups>{sheet}</NewGroups> : sheet;
}

const Refused = () => (
  <Sheet>
    <FormNote announce>{t("customers.edit.refused")}</FormNote>
  </Sheet>
);

function Opened({ businessId, customerId }: Ids) {
  const query = useQuery(customerCardOptions(api.call, businessId, customerId));
  const { data, refused, errorCode } = heldAnswer(query);
  // An edit that was refused: the names go, also when the read behind still answers.
  const [isRefused, setIsRefused] = useState(false);
  if (refused || isRefused) return <Refused />;
  if (data) return <EditFields customer={data} onRefused={() => setIsRefused(true)} />;
  const state = customersScreenState({ isPending: query.isPending, hasData: false, errorCode });
  return (
    <Sheet>
      <CustomersNote
        isOne
        state={state === "ready" ? "failed" : state}
        onRetry={() => void query.refetch()}
      />
    </Sheet>
  );
}

// Another person's details: the phone would offer the owner's own.
const PLAIN = { autoComplete: "off" } as const;
const FIELDS = [
  {
    field: "name",
    label: "newJob.name",
    input: { ...PLAIN, autoCapitalize: "words", maxLength: CUSTOMER_NAME_MAX },
  },
  {
    field: "company",
    label: "customers.company",
    input: { ...PLAIN, autoCapitalize: "words", maxLength: CUSTOMER_NAME_MAX },
  },
  {
    field: "phone",
    label: "newJob.phone",
    input: PLAIN,
  },
  {
    field: "email",
    label: "newJob.email.label",
    input: {
      ...PLAIN,
      keyboardType: "email-address",
      autoCapitalize: "none",
      autoCorrect: false,
      ltr: true,
    },
  },
  {
    field: "lastAddress",
    label: "newJob.address",
    input: { ...PLAIN, autoCapitalize: "words", maxLength: CUSTOMER_ADDRESS_MAX },
  },
] as const satisfies readonly { field: CustomerTextField; label: string; input: object }[];

function EditFields({ customer, onRefused }: { customer: CustomerCard; onRefused: () => void }) {
  const edit = useEditCustomer(customer, { onClose: closeSheet, onRefused });
  const { form, problems, failed, isSending, change, save } = edit;
  return (
    <Sheet
      footer={
        <>
          {failed ? <FormNote tone="error">{failed}</FormNote> : null}
          <Button
            loading={isSending}
            loadingLabel={t("working.saving")}
            onPress={() => void save()}
          >
            {t("customers.edit.save")}
          </Button>
        </>
      }
    >
      <FieldCard>
        {FIELDS.map(({ field, label, input }) => {
          const Field = field === "phone" ? PhoneInput : Input;
          return (
            <Field
              key={field}
              {...input}
              label={t(label)}
              value={form[field]}
              onChangeText={(text) => change({ [field]: text }, field)}
              {...(problems[field] && { error: problems[field] })}
            />
          );
        })}
      </FieldCard>
      <PropertyFields edit={edit} />
    </Sheet>
  );
}
