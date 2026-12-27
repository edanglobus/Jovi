// Postgres side of LogosRepo (B148): files.start_logo, finish_logo, logo_of, remove_logo as the
// caller (rights checked live), and logo_target and logo_for_invoice as the system.
// Spec: agent-os/specs/2026-12-21-0730-business-logo
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type {
  LogoFinishAnswer,
  LogoReadAnswer,
  LogoStartAnswer,
  LogosRepo,
  StoredLogo,
} from "../../application/ports";

const logoFields = {
  id: z.uuid(),
  fileName: z.string(),
  mimeType: z.enum(["image/png", "image/jpeg"]),
  sizeBytes: z.int(),
  addedAt: utcTime,
  bucket: z.string(),
  path: z.string(),
};
const toLogo = ({ outcome: _outcome, ...logo }: StoredLogo & { outcome: string }) => logo;

const startAnswer: z.ZodType<LogoStartAnswer> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("started"), bucket: z.string(), path: z.string() }),
  z.object({ outcome: z.enum(["taken", "not_found"]) }),
]);

const finishAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("finished"), ...logoFields })
    .transform((row): LogoFinishAnswer => ({ outcome: "finished", logo: toLogo(row) })),
  z.object({ outcome: z.enum(["missing", "not_found"]) }),
]);

const readAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("found"), ...logoFields })
    .transform((row): LogoReadAnswer => ({ outcome: "found", logo: toLogo(row) })),
  z.object({ outcome: z.enum(["none", "not_found"]) }),
]);

const removeAnswer = z
  .object({ outcome: z.enum(["removed", "none", "not_found"]) })
  .transform(({ outcome }) => outcome);

const targetRow = z.object({ path: z.string().nullable() }).optional();

export function createLogosRepo(db: Db): LogosRepo {
  const fileOf = (text: string, businessId: string, logoId: string) =>
    db.asSystem(async (query) => {
      const [answered] = await query(text, [businessId, logoId]);
      const row = targetRow.parse(answered);
      return row?.path ? { bucket: "logos", path: row.path } : null;
    });
  const answer = <T>(userId: string, text: string, params: unknown[], schema: z.ZodType<T>) =>
    db.asCaller(userId, async (query) => {
      const [row] = await query<{ answer: unknown }>(text, params);
      return schema.parse(row?.answer);
    });
  return {
    start: (userId, r) =>
      answer(
        userId,
        "select files.start_logo($1, $2, $3, $4, $5) as answer",
        [r.businessId, r.id, r.fileName, r.mimeType, r.sizeBytes],
        startAnswer,
      ),
    finish: (userId, businessId, logoId) =>
      answer(
        userId,
        "select files.finish_logo($1, $2) as answer",
        [businessId, logoId],
        finishAnswer,
      ),
    current: (userId, businessId) =>
      answer(userId, "select files.logo_of($1) as answer", [businessId], readAnswer),
    remove: (userId, businessId) =>
      answer(userId, "select files.remove_logo($1) as answer", [businessId], removeAnswer),
    target: (businessId, logoId) =>
      fileOf("select files.logo_target($1, $2) as path", businessId, logoId),
    forInvoice: (businessId, logoId) =>
      fileOf("select files.logo_for_invoice($1, $2) as path", businessId, logoId),
  };
}
