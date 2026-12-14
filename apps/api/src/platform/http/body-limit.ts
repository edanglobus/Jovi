import { MAX_BODY_BYTES } from "@jovi/shared";
import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { bodyTooLarge } from "../errors";
import type { AppEnv } from "./context";

/**
 * Refuses a body over `MAX_BODY_BYTES` with 413 `body_too_large`, through the one error handler.
 * Trusts Content-Length when there is one (Node delivers no more bytes than it says); otherwise
 * it reads and buffers at most the limit before the next handler, so auth and the route never run.
 */
export const limitBody = (): MiddlewareHandler<AppEnv> =>
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw bodyTooLarge();
    },
  });
