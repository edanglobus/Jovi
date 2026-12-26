// Where, for how much, and what the tech should know, in Edit job (B628), in New job's words.
import { leadSources } from "@jovi/shared";
import { Checkbox, ChoiceChips, FormNote, Input } from "@jovi/ui";
import { View } from "react-native";
import { t } from "../../../i18n";
import { AddressSuggestions, useAddressSuggestions } from "../../new-job";
import type { EditJobView } from "../edit-job";
import type { EditJobForm } from "../hooks/use-edit-job";

type Props = {
  businessId: string;
  view: Pick<EditJobView, "extras" | "fieldErrors">;
  onEdit: EditJobForm["editExtras"];
};

export function JobExtras({ businessId, view, onEdit }: Props) {
  const { extras, fieldErrors } = view;
  return (
    <>
      {extras.address === null ? null : (
        <Address
          businessId={businessId}
          address={extras.address}
          error={fieldErrors.address}
          onEdit={onEdit}
        />
      )}
      <Input
        label={t("newJob.price")}
        value={extras.price}
        onChangeText={(price) => onEdit({ price })}
        error={fieldErrors.quotedPriceCents}
        keyboardType="decimal-pad"
        ltr
      />
      <Input
        label={t("priced.tax")}
        placeholder={t("priced.noTax")}
        value={extras.tax}
        onChangeText={(tax) => onEdit({ tax })}
        hint={t("newJob.tax.hint")}
        error={fieldErrors.taxBasisPoints}
        keyboardType="decimal-pad"
        ltr
      />
      {extras.notes === null ? null : (
        <Input
          label={t("newJob.notes")}
          placeholder={t("newJob.notes.placeholder")}
          value={extras.notes}
          onChangeText={(notes) => onEdit({ notes })}
          error={fieldErrors.notes}
          multiline
        />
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
  const { rows, isOff, type, pick } = useAddressSuggestions({
    businessId,
    lastAddress: null,
    properties: [],
    onPick: ({ street, placeId }) => onEdit({ address: street, placeId }),
  });
  const typeAddress = (text: string) => {
    onEdit({ address: text, placeId: null });
    type(text);
  };
  return (
    <>
      <Input
        label={t("newJob.address")}
        value={address}
        onChangeText={typeAddress}
        {...(isOff && { hint: t("newJob.address.off") })}
        error={error}
        textContentType="fullStreetAddress"
      />
      <AddressSuggestions rows={rows} onPick={(row) => void pick(row)} />
    </>
  );
}
