// Saves this phone's push token for the signed-in person and removes it before sign out (B359).
// Only reads the permission: the explainer is the one place that asks (F17). The token stays in
// memory only and is never logged.
// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup
import { type PushChannel, pushChannels } from "@jovi/shared";
import type { PushDevice } from "./push-device";

export interface PushSignUpDeps {
  device: PushDevice;
  /** registerPushToken; rejects when the save fails or finds no network. */
  register: (token: string) => Promise<void>;
  /** removePushToken; rejects when the remove fails or finds no network. */
  remove: (token: string) => Promise<void>;
  /** Longest wait for the remove at sign out. */
  timeoutMs: number;
}

// No logger in the app yet: a fixed line and the error's name, never the token.
const warn = (line: string, error: unknown) =>
  console.warn(line, error instanceof Error ? error.name : "unknown");

export function createPushSignUp({ device, register, remove, timeoutMs }: PushSignUpDeps) {
  let saved: string | null = null;

  return {
    /** Android needs the channels before any token (Android 13). */
    async channels(): Promise<void> {
      try {
        for (const [id, channel] of Object.entries(pushChannels)) {
          await device.setChannel(id as PushChannel, channel);
        }
      } catch (error) {
        warn("push channels failed", error);
      }
    },
    /** Saves the token once per signed-in run, when the phone allows it. */
    async signUp(): Promise<void> {
      try {
        if ((await device.status()) !== "granted" || !device.isRealPhone()) return;
        const token = await device.token();
        if (token === saved) return;
        await register(token);
        saved = token;
      } catch (error) {
        warn("push sign-up failed", error);
      }
    },
    /** Removes the saved token while the session still holds one; never stops the sign out. */
    async beforeSignOut(): Promise<void> {
      const token = saved;
      saved = null;
      if (token === null) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      });
      try {
        await Promise.race([remove(token), late]);
      } catch (error) {
        warn("push token remove failed", error);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export type PushSignUp = ReturnType<typeof createPushSignUp>;
