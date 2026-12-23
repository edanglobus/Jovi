// Setup step 2 of a business that is there (B322): its name, phone and logo, and Continue, which sends
// only what changed.
import {
  type BusinessDetails,
  type BusinessLogo,
  getBusinessDetails,
  getBusinessLogo,
  valueOrThrow,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import { useOnce } from "../../auth";
import { phoneText } from "../../ui";
import { saveBusinessChanges, sendLogoInTime } from "../business-steps";
import { dropKept, keep } from "../kept";
import { SETUP_JOB_TYPES_PATH } from "../setup-steps";
import { watchSession } from "../watch-session";
import { useBusinessForm } from "./use-business-form";

export interface SavedBusiness {
  details: BusinessDetails;
  /** null: none. undefined: it couldn't be read. */
  logo: BusinessLogo | null | undefined;
}

export function useReadBusiness(businessId: string) {
  return useQuery({
    queryKey: ["setup", "business", businessId],
    queryFn: async (): Promise<SavedBusiness> => {
      const input = { params: { businessId } };
      const [details, logo] = await Promise.all([
        getApi().call(getBusinessDetails, input),
        getApi().call(getBusinessLogo, input),
      ]);
      return {
        details: valueOrThrow(details).business,
        logo: logo.ok ? logo.value.logo : undefined,
      };
    },
    // Read on each opening; never again under what is typed.
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useSavedBusiness({ details }: SavedBusiness) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const fields = useBusinessForm({ name: details.name, phone: phoneText(details.phone) });
  const [error, setError] = useState<TextKey | null>(null);
  const [isUnsure, setUnsure] = useState(false);
  const { busy, once } = useOnce();

  const saveDetails = async () => {
    const isSaved = await saveBusinessChanges(getApi(), details, fields.form, isUnsure);
    if (!isSaved) setUnsure(true);
    setError(isSaved ? null : "setUp.failed");
    return isSaved;
  };

  const saveLogo = async (isOver: () => boolean) => {
    if (!fields.logo) return;
    const logo = await sendLogoInTime(details.id, fields.logo.file);
    if (!isOver()) keep(client, details.id, { logo });
  };

  const save = () =>
    once(async () => {
      if (!fields.check()) return;
      const isOver = watchSession();
      if (!(await saveDetails())) return;
      await saveLogo(isOver);
      if (isOver()) return;
      await navigate({ to: SETUP_JOB_TYPES_PATH, search: { businessId: details.id } });
    });

  return {
    fields,
    error,
    busy,
    save: () => void save(),
    finishLater: () => {
      dropKept(client, details.id);
      void navigate({ to: "/" });
    },
  };
}
