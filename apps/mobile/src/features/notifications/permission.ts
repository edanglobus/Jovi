// The phone's notification permission behind a small port (B74). This build has no push
// library, so the only adapter can't tell and never asks; B73 adds the expo-notifications one.
// Spec: agent-os/specs/2026-12-14-2140-notification-center
import { t } from "../../i18n";

export type PermissionStatus = "granted" | "denied" | "undetermined" | "unavailable";

export interface PhonePermission {
  status(): Promise<PermissionStatus>;
  /** Asks the phone. Only the explainer calls it (F17: explain first). */
  ask(): Promise<PermissionStatus>;
}

export const unavailablePermission: PhonePermission = {
  status: async () => "unavailable",
  ask: async () => "unavailable",
};

export interface Banner {
  kind: "off" | "turn_on";
  title: string;
  action: "openPhoneSettings" | "openExplainer";
}

/** Off: a link to the phone's settings. Never asked: the explainer. Else no banner. */
export function bannerFor(status: PermissionStatus): Banner | null {
  if (status === "denied") {
    return { kind: "off", title: t("notifications.banner.off"), action: "openPhoneSettings" };
  }
  if (status === "undetermined") {
    return { kind: "turn_on", title: t("notifications.banner.turnOn"), action: "openExplainer" };
  }
  return null;
}

/** The explainer's two buttons: only "Turn on notifications" asks. Both close it (true). */
export async function explainerAnswer(
  answer: "turn_on" | "not_now",
  phone: PhonePermission,
): Promise<boolean> {
  if (answer === "turn_on") await phone.ask();
  return true;
}
