// The phone's notification permission behind a small port (B74). The expo-notifications adapter
// is in expo-push-device.ts (B359); a build without it can't tell and never asks.
// Spec: agent-os/specs/2026-12-14-2140-notification-center
import { t } from "../../i18n";

export type PermissionStatus = "granted" | "denied" | "undetermined" | "unavailable";

/**
 * What the phone's answer means here. A new Android phone (13 and up) says "denied" before it was ever
 * asked, so there the word counts only once the phone can't be asked any more (B790).
 */
export function statusOf(
  { status, canAskAgain }: { status: PermissionStatus; canAskAgain: boolean },
  os: string,
): PermissionStatus {
  return os === "android" && status === "denied" && canAskAgain ? "undetermined" : status;
}

export interface PhonePermission {
  status(): Promise<PermissionStatus>;
  /** Asks the phone. Only the explainer calls it (F17: explain first). */
  ask(): Promise<PermissionStatus>;
}

export const unavailablePermission: PhonePermission = {
  status: async () => "unavailable",
  ask: async () => "unavailable",
};

/** The status, or "can't tell" when the phone fails to answer. */
export async function readPermission(phone: PhonePermission): Promise<PermissionStatus> {
  try {
    return await phone.status();
  } catch (error) {
    console.warn(
      "notification permission read failed",
      error instanceof Error ? error.name : "unknown",
    );
    return "unavailable";
  }
}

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

/**
 * The explainer's two buttons: only "Turn on notifications" asks. Both close it (true), also
 * when the ask fails. onGranted starts when the phone says yes (B359: save the push token at
 * once); the explainer never waits for it, so it must handle its own failures.
 */
export async function explainerAnswer(
  answer: "turn_on" | "not_now",
  phone: PhonePermission,
  onGranted?: () => Promise<void>,
): Promise<boolean> {
  if (answer === "turn_on") {
    try {
      if ((await phone.ask()) === "granted") void onGranted?.();
    } catch (error) {
      console.warn(
        "notification permission ask failed",
        error instanceof Error ? error.name : "unknown",
      );
    }
  }
  return true;
}
