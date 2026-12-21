// The Business details drawer's state (B295): read on open, one PATCH with only the changed
// fields on Save, field errors in place.
import {
  type BusinessDetails,
  type GooglePlace,
  getBusinessDetails,
  updateBusinessDetails,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import {
  addressLine,
  changedFields,
  type DetailsForm,
  detailsForm,
  type FieldErrors,
  fieldErrors,
  settleUpCloses,
} from "../business-details";

const detailsKey = (businessId: string) => ["settings", businessId, "details"] as const;

export function useBusinessDetails(businessId: string, onSaved: () => void) {
  const client = useQueryClient();
  const details = useQuery({
    queryKey: detailsKey(businessId),
    queryFn: async () => {
      const result = await getApi().call(getBusinessDetails, { params: { businessId } });
      if (!result.ok) throw new Error(result.error.code);
      return result.value.business;
    },
    staleTime: 0,
    // The phone and address leave memory with the drawer.
    gcTime: 0,
  });
  const business = details.data;
  const [edits, setEdits] = useState<Partial<DetailsForm>>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<TextKey | null>(null);
  const [busy, setBusy] = useState(false);
  const form: DetailsForm | null = business ? { ...detailsForm(business), ...edits } : null;

  const edit = (part: Partial<DetailsForm>) => setEdits((current) => ({ ...current, ...part }));

  const save = async (saved: BusinessDetails, wanted: DetailsForm) => {
    const body = changedFields(saved, wanted);
    if (Object.keys(body).length === 0) return onSaved();
    setBusy(true);
    const result = await getApi().call(updateBusinessDetails, { params: { businessId }, body });
    setBusy(false);
    if (result.ok) {
      client.setQueryData(detailsKey(businessId), result.value.business);
      return onSaved();
    }
    if (result.error.code === "validation_failed" && result.error.details?.length) {
      setErrors(fieldErrors(result.error.details));
      setFailure(null);
      return;
    }
    setErrors({});
    setFailure(result.status === undefined ? "settings.network" : "settings.saveFailed");
  };

  return {
    state: details.isError ? "failed" : business ? "ready" : "loading",
    form,
    address: addressLine(business?.address ?? null),
    retry: () => void details.refetch(),
    errors,
    failure,
    busy,
    setName: (name: string) => edit({ name }),
    setPhone: (phone: string) => edit({ phone }),
    pick: (place: GooglePlace | null) => edit({ place }),
    pickDay: (settleUpWeekday: number) => edit({ settleUpWeekday }),
    closes: (picked: number) => (business ? settleUpCloses(business, picked, new Date()) : ""),
    save: () => (business && form ? save(business, form) : undefined),
  } as const;
}
