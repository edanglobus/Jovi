// HTTP side of importing past jobs (spec 2026-12-27-0930-import-past-jobs).
import {
  checkJobImport as checkRoute,
  importJobs as importRoute,
  listJobImports as listRoute,
  undoJobImport as undoRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { limiter, type RateLimits } from "../../../../platform/rate-limit";
import type {
  checkJobImport,
  ImportRefusal,
  importJobs,
  listJobImports,
  undoJobImport,
} from "../../application/import-jobs";

export interface JobImportRouteDeps {
  checkJobImport: ReturnType<typeof checkJobImport>;
  importJobs: ReturnType<typeof importJobs>;
  listJobImports: ReturnType<typeof listJobImports>;
  undoJobImport: ReturnType<typeof undoJobImport>;
  rateLimits: RateLimits;
}

// Reading a file is the heaviest call we have; every choice on the page reads it again.
const FILES_PER_HOUR = 120;

const REFUSED = {
  import_not_ready: "A column is wrong or missing. Check the file again",
  import_changed: "What would come in has changed. Check the file again",
  import_id_taken: "This id is taken. Send another one",
} as const;

function refused(refusal: ImportRefusal): AppError {
  if (refusal in REFUSED) {
    const code = refusal as keyof typeof REFUSED;
    return conflict(code, REFUSED[code]);
  }
  return new AppError({
    kind: "unprocessable",
    code: "import_unreadable",
    message: "This file can't be read",
    details: [{ path: "file", message: refusal }],
  });
}

export function mountJobImportRoutes(app: Hono<AppEnv>, deps: JobImportRouteDeps) {
  const files = limiter(deps.rateLimits, {
    name: "job_import_per_user",
    limit: FILES_PER_HOUR,
    windowMs: 3_600_000,
  });
  const countFile = async (userId: string) => {
    if (await files.hit(userId)) return;
    throw new AppError({
      kind: "rate_limited",
      code: "too_many_requests",
      message: "Too many files in the last hour. Try again later",
    });
  };

  mountRoute(app, checkRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "import.run");
    await countFile(caller.userId);
    const result = await deps.checkJobImport(caller.userId, body);
    if (!result.ok) throw refused(result.error);
    return result.value;
  });

  mountRoute(app, importRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "import.run");
    await countFile(caller.userId);
    const result = await deps.importJobs(caller.userId, body);
    if (!result.ok) throw refused(result.error);
    return result.value;
  });

  mountRoute(app, listRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "import.run");
    return { imports: await deps.listJobImports(caller.userId, query.businessId) };
  });

  mountRoute(app, undoRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "import.run");
    const answer = await deps.undoJobImport(caller.userId, body.businessId, params.importId);
    if (answer.outcome === "not_found") throw notFound("not_found", "Not found");
    return { jobs: answer.jobs, customers: answer.customers };
  });
}
