// Brings in past jobs from a file. The file comes with every call and is read again each time: we
// keep nothing of it, and never trust the page's word on what is in it.
// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
import {
  err,
  type ImportChoices,
  type ImportFileProblem,
  type ImportPicture,
  type JobImport,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  ok,
  oneLine,
  type Result,
} from "@jovi/shared";
import { askedOf, importPicture, type JobToSave } from "../domain/import-picture";
import type { FileReader, JobImportsRepo } from "./ports";

interface Deps {
  files: FileReader;
  imports: JobImportsRepo;
}
interface FileToRead {
  businessId: string;
  file: { name: string; base64: string };
  choices: ImportChoices;
}
interface WholeFile {
  picture: ImportPicture;
  jobs: JobToSave[];
  version: number;
}

async function readFile(
  deps: Deps,
  userId: string,
  { businessId, file, choices }: FileToRead,
): Promise<Result<WholeFile, ImportFileProblem>> {
  const bytes = Buffer.from(file.base64, "base64");
  if (bytes.length > MAX_IMPORT_FILE_BYTES) return err("too_big");
  const read = await deps.files.read(bytes, { rows: MAX_IMPORT_ROWS });
  if (!read.ok) return err(read.problem);
  const { sheets } = read;
  const facts = await deps.imports.facts(userId, { businessId, ...askedOf({ sheets, choices }) });
  const whole = importPicture({
    fileName: oneLine(file.name) || "File",
    sheets,
    choices,
    facts,
  });
  return whole.jobs.length > MAX_IMPORT_ROWS
    ? err("too_many_rows")
    : ok({ ...whole, version: facts.version });
}

export function checkJobImport(deps: Deps) {
  return async (
    userId: string,
    ask: FileToRead,
  ): Promise<Result<{ picture: ImportPicture }, ImportFileProblem>> => {
    const read = await readFile(deps, userId, ask);
    return read.ok ? ok({ picture: read.value.picture }) : read;
  };
}

export type ImportRefusal =
  | ImportFileProblem
  | "import_not_ready"
  | "import_changed"
  | "import_id_taken";

export function importJobs(deps: Deps) {
  return async (
    userId: string,
    ask: FileToRead & { id: string; seen: { jobs: number; chargedCents: number } },
  ): Promise<Result<{ import: JobImport }, ImportRefusal>> => {
    const { businessId, id, seen } = ask;
    // A retry after a lost answer: its jobs are saved now, so reading again would find none.
    const before = (await deps.imports.list(userId, businessId)).find((one) => one.id === id);
    if (before) return ok({ import: before });
    const read = await readFile(deps, userId, ask);
    if (!read.ok) return read;
    const { picture, jobs, version } = read.value;
    const { check } = picture;
    if (!check) {
      // Every row is saved by now: another import came first.
      return err(picture.problem?.code === "no_jobs" ? "import_changed" : "import_not_ready");
    }
    if (check.jobs !== seen.jobs || check.chargedCents !== seen.chargedCents) {
      return err("import_changed");
    }
    const saved = await deps.imports.save(userId, {
      id,
      businessId,
      fileName: picture.fileName,
      leftOutRows: picture.leftOut.length,
      version,
      jobs,
    });
    switch (saved.outcome) {
      case "saved":
        return ok({ import: saved.import });
      case "changed":
        return err("import_changed");
      case "id_taken":
        return err("import_id_taken");
    }
  };
}

export const listJobImports =
  ({ imports }: Pick<Deps, "imports">) =>
  (userId: string, businessId: string) =>
    imports.list(userId, businessId);

export const undoJobImport =
  ({ imports }: Pick<Deps, "imports">) =>
  (userId: string, businessId: string, importId: string) =>
    imports.undo(userId, businessId, importId);
