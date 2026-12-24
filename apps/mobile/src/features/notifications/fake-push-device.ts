// Test fake of the PushDevice port (B359): no native code. Records every call; tests set the
// permission, whether it is a real phone, and the token or the error token() throws.
// B361: keeps the buttons set, and tests press them with press() or `kept`.
// B389: arrive() is a push that comes while the app is in front.
// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup, 2026-12-22-1130-offer-push-buttons,
// 2026-12-24-0430-push-opens-job
import type { PushChannel } from "@jovi/shared";
import type { PermissionStatus } from "./permission";
import type { PushButton, PushDevice, PushResponse } from "./push-device";

type Importance = "max" | "high" | "default";

export interface FakePushDevice extends PushDevice {
  permission: PermissionStatus;
  /** What ask() answers (the phone's yes or no). */
  answer: PermissionStatus;
  realPhone: boolean;
  /** The token token() gives, or the error it throws. */
  give: string | Error;
  calls: string[];
  channels: { id: PushChannel; name: string; importance: Importance }[];
  asked: number;
  tokenReads: number;
  /** The error stopDelivery() throws, or null. */
  stopFail: Error | null;
  buttons: { category: string; buttons: readonly PushButton[] }[];
  /** The error setButtons() throws, or null. */
  buttonsFail: Error | null;
  /** The press that started the app, kept by the phone until clearResponse(). */
  kept: PushResponse | null;
  dismissed: string[];
  cleared: number;
  /** A press reaches the listeners while the app runs. */
  press(response: PushResponse): void;
  /** A push arrives with the app in front. Answers whether it shows. */
  arrive(data: unknown): boolean;
}

export const fakeToken = "ExponentPushToken[abcdefghij0123456789]";

export function fakePushDevice(start: Partial<FakePushDevice> = {}): FakePushDevice {
  const listeners = new Set<(response: PushResponse) => void>();
  // With no rule set the package shows every push.
  let shows: (data: unknown) => boolean = () => true;
  const fake: FakePushDevice = {
    permission: "granted",
    answer: "granted",
    realPhone: true,
    give: fakeToken,
    calls: [],
    channels: [],
    asked: 0,
    tokenReads: 0,
    stopFail: null,
    buttons: [],
    buttonsFail: null,
    kept: null,
    dismissed: [],
    cleared: 0,
    ...start,
    async status() {
      fake.calls.push("status");
      return fake.permission;
    },
    async ask() {
      fake.calls.push("ask");
      fake.asked += 1;
      fake.permission = fake.answer;
      return fake.answer;
    },
    isRealPhone() {
      fake.calls.push("isRealPhone");
      return fake.realPhone;
    },
    async setChannel(id, channel) {
      fake.calls.push(`setChannel:${id}`);
      fake.channels.push({ id, ...channel });
    },
    async token() {
      fake.calls.push("token");
      fake.tokenReads += 1;
      if (fake.give instanceof Error) throw fake.give;
      return fake.give;
    },
    async stopDelivery() {
      fake.calls.push("stopDelivery");
      if (fake.stopFail !== null) throw fake.stopFail;
    },
    async setButtons(category, buttons) {
      fake.calls.push(`setButtons:${category}`);
      if (fake.buttonsFail !== null) throw fake.buttonsFail;
      fake.buttons.push({ category, buttons });
    },
    onResponse(listener) {
      fake.calls.push("onResponse");
      listeners.add(listener);
      if (fake.kept !== null) listener(fake.kept);
      return () => {
        listeners.delete(listener);
      };
    },
    async clearResponse() {
      fake.cleared += 1;
      fake.kept = null;
    },
    async dismiss(id) {
      fake.dismissed.push(id);
    },
    showInFront(decide) {
      shows = decide;
    },
    arrive: (data) => shows(data),
    press(response) {
      for (const listener of [...listeners]) listener(response);
    },
  };
  return fake;
}
