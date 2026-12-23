// Public API of the push integration. Pick the adapter from config, nowhere else.
import { type Config, emailLinks, realAddress } from "../../platform/config";
import type { Logger } from "../../platform/logger";
import { createExpoPushSender } from "./expo";
import { createExpoPushReceipts } from "./expo-receipts";
import { createFakePushReceipts, createFakePushSender } from "./fake";
import type { PushDevices, PushReceipts, PushSender } from "./port";

export type {
  PushDevices,
  PushFailReason,
  PushMessage,
  PushReceipt,
  PushReceipts,
  PushSender,
  PushTicket,
} from "./port";
export { PushSendFailed } from "./port";
export { createFakePushReceipts, createFakePushSender };

export function createPushSender(
  config: Config,
  deps: { devices?: PushDevices; logger?: Logger; fetch?: typeof globalThis.fetch } = {},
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
      if (!deps.logger) throw new Error("The Expo push sender needs a logger");
      return createExpoPushSender({
        accessToken: config.EXPO_ACCESS_TOKEN,
        devices: deps.devices,
        logger: deps.logger,
        fetch: deps.fetch ?? globalThis.fetch,
        webAddress: realAddress(emailLinks(config)),
      });
  }
}

/** Reads Expo receipts (B360). The fake sender keeps no tickets, so the fake reads none. */
export function createPushReceipts(
  config: Config,
  deps: { fetch?: typeof globalThis.fetch } = {},
): PushReceipts {
  switch (config.PUSH_PROVIDER) {
    case "fake":
      return createFakePushReceipts();
    case "expo":
      if (!config.EXPO_ACCESS_TOKEN) {
        throw new Error("EXPO_ACCESS_TOKEN is required with PUSH_PROVIDER=expo");
      }
      return createExpoPushReceipts({
        accessToken: config.EXPO_ACCESS_TOKEN,
        fetch: deps.fetch ?? globalThis.fetch,
      });
  }
}
