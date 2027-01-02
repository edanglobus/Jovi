// Where, for how much, and what the tech should know, in Edit job (B628), in New job's words.
import { keepsPick, leadSources } from "@jovi/shared";
import {
  Checkbox,
  ChoiceChips,
  FormNote,
  GroupCard,
  type IconName,
  Input,
  type InputProps,
  InputRow,
} from "@jovi/ui";
import { Fragment, useRef } from "react";
import { View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { AddressSuggestions, useAddressSuggestions } from "../../new-job";
import type { EditJobView } from "../edit-job";
import type { EditJobForm } from "../hooks/use-edit-job";

type Props = {
  businessId: string;
  view: Pick<EditJobView, "extras" | "fieldErrors">;
  onEdit: EditJobForm["editExtras"];
};

/** A field of the page: in the new look one row of a white card. */
function Field({ icon, ...props }: Omit<InputProps, "size"> & { icon: IconName }) {
  return useIsNewLook() ? <InputRow icon={icon} {...props} /> : <Input {...props} />;
}

/** Null when the person may not see it. */
export function JobAddress({ businessId, view, onEdit }: Props) {
  const { extras, fieldErrors } = view;
  if (extras.address === null) return null;
  return (
    <Address
      businessId={businessId}
      address={extras.address}
      error={fieldErrors.address}
      onEdit={onEdit}
    />
  );
}

export function JobExtras(props: Props) {
  const { extras, fieldErrors } = props.view;
  const { onEdit } = props;
  const isNewLook = useIsNewLook();
  const Card = isNewLook ? GroupCard : Fragment;
  return (
    <>
      {/* The new look has where it is first on the page. */}
      {isNewLook ? null : <JobAddress {...props} />}
      <Card>
        <Field
          icon="wallet"
          label={t("newJob.price")}
          value={extras.price}
          onChangeText={(price) => onEdit({ price })}
          error={fieldErrors.quotedPriceCents}
          keyboardType="decimal-pad"
          ltr
        />
        <Field
          icon="list"
          label={t("priced.tax")}
          placeholder={t("priced.noTax")}
          value={extras.tax}
          onChangeText={(tax) => onEdit({ tax })}
          hint={t("newJob.tax.hint")}
          error={fieldErrors.taxBasisPoints}
          keyboardType="decimal-pad"
          ltr
        />
      </Card>
      {extras.notes === null ? null : (
        <Card>
          <Field
            icon="message"
            label={t(isNewLook ? "newJob.beforeYouGoIn" : "newJob.notes")}
            placeholder={t("newJob.notes.placeholder")}
            value={extras.notes}
            onChangeText={(notes) => onEdit({ notes })}
            error={fieldErrors.notes}
            multiline
          />
        </Card>
      )}
      <View>
        <Checkbox
          label={t("newJob.urgent")}
          checked={extras.urgent}
          onCheckedChange={(urgent) => onEdit({ urgent })}
          accessibilityHint={t("newJob.urgent.hint")}
        />
        <FormNote>{t("newJob.urgent.hint")}</FormNote>
      </View>
      <ChoiceChips
        label={t("newJob.source")}
        choices={leadSources.map((value) => ({ value, label: t(`newJob.source.${value}`) }))}
        picked={extras.leadSource}
        onPick={(leadSource) => onEdit({ leadSource })}
      />
    </>
  );
}

function Address(props: {
  businessId: string;
  address: string;
  error: string | undefined;
  onEdit: Props["onEdit"];
}) {
  const { businessId, address, error, onEdit } = props;
  const picked = useRef<{ street: string; placeId: string } | null>(null);
  const { rows, trouble, type, pick } = useAddressSuggestions({
    businessId,
    lastAddress: null,
    properties: [],
    onPick: ({ street, placeId }) => {
      picked.current = placeId ? { street, placeId } : null;
      onEdit({ address: street, placeId });
    },
  });
  const Card = useIsNewLook() ? GroupCard : Fragment;
  const typeAddress = (text: string) => {
    // An apt added after the picked address is still that place (B991).
    const kept = picked.current && keepsPick(picked.current.street, text) ? picked.current : null;
    picked.current = kept;
    onEdit({ address: text, placeId: kept?.placeId ?? null });
    type(text);
  };
  return (
    <>
      <Card>
        <Field
          icon="map"
          label={t("newJob.address")}
          value={address}
          onChangeText={typeAddress}
          {...(trouble && { hint: t(`newJob.address.${trouble}`) })}
          error={error}
          textContentType="fullStreetAddress"
        />
      </Card>
      <AddressSuggestions rows={rows} onPick={(row) => void pick(row)} />
    </>
  );
}
