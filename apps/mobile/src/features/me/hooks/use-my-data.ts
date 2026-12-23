import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { api, sessionStore, useSignedIn } from "../../auth";
import { accountWipe, personFiles, type ShareDevice, shareDeviceNow } from "../../shell";
import { createMyData } from "../my-data";
import { useFormView } from "./use-form-view";

/** The share device of the last press: it shares nothing once the person who pressed left. */
function createPressDevice() {
  let device: ShareDevice | null = null;
  const pressed = () => {
    if (!device) throw new Error("Nothing was pressed");
    return device;
  };
  return {
    /** Runs a press with the device of the person signed in now. */
    press(run: () => Promise<void>) {
      device = shareDeviceNow();
      return run();
    },
    files: {
      write: async (_userId: string, name: string, base64: string) =>
        pressed().writeFile(name, base64),
      share: async (uri: string, mimeType: string) => pressed().share(uri, mimeType),
      remove: personFiles.remove,
    },
  };
}

/** "Download my data" (B324) of whoever opened the screen. */
export function useMyData() {
  const signedIn = useSignedIn();
  const [device] = useState(createPressDevice);
  const [data] = useState(() =>
    createMyData({
      api,
      userId: signedIn?.userId ?? "",
      session: sessionStore,
      businesses: signedIn?.businesses ?? {},
      files: device.files,
      accountWipe,
      newId: randomUUID,
    }),
  );
  const view = useFormView(data);
  return {
    view,
    download: () => device.press(data.download),
    tryAgain: () => device.press(data.tryAgain),
  };
}
