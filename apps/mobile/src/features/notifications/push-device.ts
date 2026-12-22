// The phone side of push behind one port (B359): permission, Android channels and the Expo push
// token. The expo adapter is expo-push-device.ts; tests use fake-push-device.ts.
// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup
import type { PushChannel } from "@jovi/shared";
import type { PhonePermission } from "./permission";

export interface PushDevice extends PhonePermission {
  /** false on a simulator or emulator: no Expo token there. */
  isRealPhone(): boolean;
  /** Android only (no-op elsewhere): create or update one channel. */
  setChannel(
    id: PushChannel,
    channel: { name: string; importance: "max" | "high" | "default" },
  ): Promise<void>;
  /** This install's Expo push token (`ExponentPushToken[...]`). Throws when the phone can't get one. */
  token(): Promise<string>;
}

/** An app built before expo-notifications: can't tell, never asks, never has a token. */
export const unavailablePushDevice: PushDevice = {
  status: async () => "unavailable",
  ask: async () => "unavailable",
  isRealPhone: () => false,
  setChannel: async () => undefined,
  token: async () => {
    throw new Error("no push module in this build");
  },
};
