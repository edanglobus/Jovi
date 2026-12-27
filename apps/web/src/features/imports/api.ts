// The import's calls. The file goes with every check, as the API keeps none of it.
import {
  type ApiResult,
  checkJobImport,
  type ImportChoices,
  importJobs,
  listJobImports,
  undoJobImport,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";

export interface PickedFile {
  name: string;
  base64: string;
}

export const checkFile = (businessId: string, file: PickedFile, choices: ImportChoices) =>
  getApi().call(checkJobImport, { body: { businessId, file, choices } });

export const sendImport = (body: {
  id: string;
  businessId: string;
  file: PickedFile;
  choices: ImportChoices;
  seen: { jobs: number; chargedCents: number };
}) => getApi().call(importJobs, { body });

export const readImports = async (businessId: string) =>
  valueOrThrow(await getApi().call(listJobImports, { query: { businessId } })).imports;

export const undoImport = async (businessId: string, importId: string) =>
  valueOrThrow(await getApi().call(undoJobImport, { params: { importId }, body: { businessId } }));

/** Why a call failed: the file's own problem, else the error code. */
export const problemOf = ({ error }: Extract<ApiResult<unknown>, { ok: false }>): string =>
  error.code === "import_unreadable"
    ? (error.details?.[0]?.message ?? error.code)
    : error.code === "body_too_large"
      ? "too_big"
      : error.code;
