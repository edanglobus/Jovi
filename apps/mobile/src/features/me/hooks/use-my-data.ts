import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { api, sessionStore, useSignedIn } from "../../auth";
import { accountWipe, personFiles, shareDevice } from "../../shell";
import { createMyData } from "../my-data";
import { useFormView } from "./use-form-view";

/** "Download my data" (B324) of whoever opened the screen. */
export function useMyData() {
  const signedIn = useSignedIn();
  const [data] = useState(() =>
    createMyData({
      api,
      userId: signedIn?.userId ?? "",
      session: sessionStore,
      businesses: signedIn?.businesses ?? {},
      files: { ...personFiles, share: shareDevice.share },
      markOf: accountWipe.markOf,
      newId: randomUUID,
    }),
  );
  const view = useFormView(data);
  return { view, download: data.download, tryAgain: data.tryAgain };
}
