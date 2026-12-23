// The phone side of push behind one port: permission, Android channels and the Expo push token
// (B359), and the buttons on a push and what the person pressed (B361). The expo adapter is
// expo-push-device.ts; tests use fake-push-device.ts.
// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup, 2026-12-22-1130-offer-push-buttons
import type { PushChannel } from "@jovi/shared";
import type { PhonePermission } from "./permission";

/** One button on a push (B361). */
export interface PushButton {
  id: string;
  label: string;
  /** Without it a closed app never gets the press. */
  opensApp: boolean;
  /** iPhone only: Android ignores it. */
  needsUnlock: boolean;
}

/** A person tapped a push or pressed one of its buttons. */
export interface PushResponse {
  /** The push's id on this phone, for dismiss(). */
  id: string;
  /** The button's id; a normal tap has the phone's own. */
  action: string;
  /** As it came with the push: check it before use. */
  data: unknown;
}

export interface PushDevice extends PhonePermission {
  /** false on a simulator or emulator: no Expo token there. */
  isRealPhone(): boolean;
  /** Android only (no-op elsewhere): create or update one channel. */
  setChannel(
    id: PushChannel,
    channel: { name: string; importance: "max" | "high" | "default" },
  ): Promise<void>;
  /**
   * This install's Expo push token (`ExponentPushToken[...]`). Throws when the phone can't get
   * one.
   */
  token(): Promise<string>;
  /** This install gets no remote push until token() is read again. */
  stopDelivery(): Promise<void>;
  /** The buttons every push of this category shows, in this order. */
  setButtons(category: string, buttons: readonly PushButton[]): Promise<void>;
  /**
   * Each tap and press from now on, and at once the one that started the app, if it is still
   * kept. The same press may come twice. Answers how to stop.
   */
  onResponse(listener: (response: PushResponse) => void): () => void;
  /** Forgets the kept response, so it is not read again. */
  clearResponse(): Promise<void>;
  /** Takes one push away from the phone's list. */
  dismiss(id: string): Promise<void>;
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
  stopDelivery: async () => undefined,
  setButtons: async () => undefined,
  onResponse: () => () => undefined,
  clearResponse: async () => undefined,
  dismiss: async () => undefined,
};
