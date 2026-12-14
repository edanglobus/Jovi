import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { bodyTooLarge } from "../errors";
import type { AppEnv } from "./context";

/**
 * Biggest request body /v1 takes. The API speaks JSON only (photos go to storage with a signed
 * link), and the biggest V0 body is a few KiB, so more is a mistake or an attack.
 */
export const MAX_BODY_BYTES = 256 * 1024;

/**
 * Refuses a body over the limit with 413 `body_too_large`, through the one error handler.
 * Checks Content-Length first and counts a streamed body as a route reads it.
 */
export const limitBody = (): MiddlewareHandler<AppEnv> =>
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw bodyTooLarge();
    },
  });
