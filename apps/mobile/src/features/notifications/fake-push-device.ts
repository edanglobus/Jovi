// Test fake of the PushDevice port (B359): no native code. Records every call; tests set the
// permission, whether it is a real phone, and the token or the error token() throws.
// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup
import type { PushChannel } from "@jovi/shared";
import type { PermissionStatus } from "./permission";
import type { PushDevice } from "./push-device";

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
}

export const fakeToken = "ExponentPushToken[abcdefghij0123456789]";

export function fakePushDevice(start: Partial<FakePushDevice> = {}): FakePushDevice {
  const fake: FakePushDevice = {
    permission: "granted",
    answer: "granted",
    realPhone: true,
    give: fakeToken,
    calls: [],
    channels: [],
    asked: 0,
    tokenReads: 0,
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
  };
  return fake;
}
