// Public API of the push integration. Pick the adapter from config, nowhere else.
import type { Config } from "../../platform/config";
import { createExpoPushSender } from "./expo";
import { createFakePushSender } from "./fake";
import type { PushDevices, PushSender } from "./port";

export type { PushDevices, PushFailReason, PushMessage, PushSender } from "./port";
export { PushSendFailed } from "./port";
export { createFakePushSender };

export function createPushSender(
  config: Config,
  deps: { devices?: PushDevices; fetch?: typeof globalThis.fetch } = {},
): PushSender {
  switch (config.PUSH_PROVIDER) {
    case "fake":
      return createFakePushSender();
    case "expo":
      // loadConfig already requires it with expo; this guards a hand-made Config.
      if (!config.EXPO_ACCESS_TOKEN) {
        throw new Error("EXPO_ACCESS_TOKEN is required with PUSH_PROVIDER=expo");
      }
      if (!deps.devices) throw new Error("The Expo push sender needs the push devices");
      return createExpoPushSender({
        accessToken: config.EXPO_ACCESS_TOKEN,
        devices: deps.devices,
        fetch: deps.fetch ?? globalThis.fetch,
      });
  }
}
