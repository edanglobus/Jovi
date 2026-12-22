import { createMyDataSteps } from "@jovi/shared";
import { useState } from "react";
import { getApi } from "../../../api";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { downloadFile } from "../../ui";
import { useSteps } from "./use-steps";

/** "Download my data" (B324). `getApi()` drops an answer that lands after the session ended. */
export function useMyData() {
  const businesses = useBusinesses();
  const [steps] = useState(() =>
    createMyDataSteps({
      api: getApi(),
      businesses: () => businesses,
      newId: () => crypto.randomUUID(),
      save: async ({ fileBase64, mimeType }) =>
        downloadFile(document, { name: t("settings.data.fileName"), mimeType, base64: fileBase64 }),
    }),
  );
  return { data: useSteps(steps), download: steps.download, tryAgain: steps.tryAgain };
}
