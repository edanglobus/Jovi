// Public API of the push integration. Pick the adapter from config, nowhere else.
import type { Config } from "../../platform/config";
import { createFakePushSender } from "./fake";
import type { PushSender } from "./port";

export type { PushMessage, PushSender } from "./port";
export { createFakePushSender };

export function createPushSender(config: Config): PushSender {
  switch (config.PUSH_PROVIDER) {
    case "fake":
      return createFakePushSender();
    case "expo":
      throw new Error("Expo push adapter is not built yet (B73)");
  }
}
