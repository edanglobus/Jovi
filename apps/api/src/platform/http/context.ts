import type { MiddlewareHandler } from "hono";
import { routePath } from "hono/route";
import type { Logger } from "../logger";
import type { Caller } from "./token";

export interface AppEnv {
  // caller is set by the auth middleware, so only /v1 routes have it.
  Variables: { requestId: string; logger: Logger; caller?: Caller };
}

const REQUEST_ID_HEADER = "x-request-id";
// A caller's id is logged and echoed back, so only short, plain ids are kept.
const SAFE_ID = /^[\w-]{1,128}$/;

/** Cloud Run sends "TRACE_ID/SPAN;o=1". Reusing the trace id links our logs to its request log. */
function readTraceId(header: string | undefined): string | undefined {
  const id = header?.split("/")[0];
  return id && SAFE_ID.test(id) ? id : undefined;
}

/**
 * Gives every request an id and a logger that carries it, and writes one access log line.
 * The id goes back in the response so a user's bug report can be matched to the logs.
 */
export function requestContext(logger: Logger, projectId?: string): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const traceId = readTraceId(c.req.header("x-cloud-trace-context"));
    const callerId = c.req.header(REQUEST_ID_HEADER);
    const requestId =
      (callerId && SAFE_ID.test(callerId) ? callerId : undefined) ?? traceId ?? crypto.randomUUID();
    const trace = traceId && projectId ? `projects/${projectId}/traces/${traceId}` : undefined;
    const requestLogger = logger.child({
      requestId,
      ...(trace ? { "logging.googleapis.com/trace": trace } : {}),
    });

    c.set("requestId", requestId);
    c.set("logger", requestLogger);
    c.header(REQUEST_ID_HEADER, requestId);

    const started = performance.now();
    await next();

    const status = c.res.status;
    const fields = {
      method: c.req.method,
      route: routePath(c, -1), // the pattern (/v1/jobs/:id), never the raw URL with query data
      status,
      durationMs: Math.round(performance.now() - started),
    };
    // A 4xx already has its warn line from the error handler ("expected error", with its code).
    if (status >= 500) requestLogger.error("request failed", fields);
    else requestLogger.info(status >= 400 ? "request rejected" : "request", fields);
  };
}
