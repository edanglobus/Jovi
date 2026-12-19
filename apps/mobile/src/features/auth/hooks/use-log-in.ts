import { randomUUID } from "expo-crypto";
import { useState, useSyncExternalStore } from "react";
import { api, sessionAdopter } from "../app-auth";
import { createDeviceId } from "../device-id";
import { deviceStorage } from "../device-storage";
import { createLogInForm } from "../log-in-form";

const deviceId = createDeviceId(deviceStorage, randomUUID);

/** Log in (B44): a signed-in answer opens the tabs through the session store. */
export function useLogIn() {
  const [form] = useState(() => createLogInForm({ api, adopter: sessionAdopter, deviceId }));
  const view = useSyncExternalStore(form.subscribe, form.view);
  return { view, change: form.change, submit: form.submit };
}
