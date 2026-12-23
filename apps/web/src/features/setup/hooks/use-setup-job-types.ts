// Setup step 3's state (B285, B322): the job types read, the ticked and typed rows, and Continue (one
// at a time). Typed rows wait in the page's QueryClient (kept.ts), so Back keeps them.
import { confirmGetStartedSetup, listJobTypes, valueOrThrow } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import { useOnce, withinLimit } from "../../auth";
import {
  type JobTypeRow,
  type Lines,
  newRow,
  type RowText,
  rowsOf,
  saveJobTypes,
} from "../job-types-steps";
import { dropKept, keep, keptOf } from "../kept";
import { SETUP_BUSINESS_PATH, SETUP_INVITE_PATH } from "../setup-steps";
import { watchSession } from "../watch-session";

/** How long Continue waits for the confirm, so that a hung call holds no page. */
const CONFIRM_LIMIT_MS = 5 * 1000;

const newId = () => crypto.randomUUID();
/** "Something else" has no job types: it starts with a row to type in. */
const orOneRow = (rows: JobTypeRow[]) => (rows.length > 0 ? rows : [newRow(newId)]);

export function useSetupJobTypes(businessId: string) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [{ rows: keptRows, isLogoMissing, savedPack }] = useState(() => keptOf(client, businessId));
  const [rows, setRows] = useState<readonly JobTypeRow[] | null>(keptRows ?? null);
  const readList = async () =>
    valueOrThrow(await getApi().call(listJobTypes, { query: { businessId } })).jobTypes;
  const read = useQuery({
    queryKey: ["setup", "job-types", businessId],
    queryFn: readList,
    // Once there are rows, a new read must not touch them.
    enabled: rows === null,
    staleTime: 0,
    gcTime: 0,
  });
  // Rows start from the first answer to this visit, set during render so no empty list flashes.
  if (rows === null && read.data && read.isFetchedAfterMount) setRows(orOneRow(rowsOf(read.data)));
  const [lines, setLines] = useState<Lines>({});
  const [error, setError] = useState<TextKey | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [touchedKey, setTouchedKey] = useState<string | null>(null);
  const { busy, once } = useOnce();

  const show = (next: readonly JobTypeRow[]) => {
    setRows(next);
    keep(client, businessId, { rows: next });
  };
  const change = (key: string, changes: (row: JobTypeRow) => Partial<JobTypeRow>) => {
    // Its answer sets the rows again.
    if (busy || rows === null) return;
    show(rows.map((row) => (row.key === key ? { ...row, ...changes(row) } : row)));
    setLines(({ [key]: _old, ...others }) => others);
    setTouchedKey(key);
  };

  /** Shows what a save left. True when all of it went through. */
  const showSaved = ({ rows: left, outcome }: Awaited<ReturnType<typeof saveJobTypes>>) => {
    show(orOneRow(left));
    setLines(outcome.kind === "lines" ? outcome.lines : {});
    setError(outcome.kind === "failed" ? outcome.error : null);
    return outcome.kind === "done";
  };

  const save = () =>
    once(async () => {
      if (rows === null) return;
      const isOver = watchSession();
      const readJobTypes = () => readList().catch(() => null);
      const result = await saveJobTypes({ api: getApi(), businessId, rows, readJobTypes });
      if (isOver() || !showSaved(result)) return;
      // B488: Continue counts as checked even with nothing changed. A failure or no answer is
      // ignored on purpose: it only leaves the step open in Get started.
      const confirm = getApi().call(confirmGetStartedSetup, { body: { businessId } });
      await withinLimit(confirm, CONFIRM_LIMIT_MS).catch(() => null);
      if (isOver()) return;
      dropKept(client, businessId);
      await navigate({ to: SETUP_INVITE_PATH, search: { businessId } });
    });

  return {
    state: rows ? "ready" : read.isError && !read.isFetching ? "failed" : "loading",
    retry: () => void read.refetch(),
    rows: rows ?? [],
    lines,
    error,
    busy,
    focusKey,
    touchedKey,
    isLogoMissing: isLogoMissing ?? false,
    savedPack: savedPack ?? null,
    type: (key: string, typed: Partial<RowText>) =>
      change(key, (row) => ({ typed: { ...row.typed, ...typed } })),
    tick: (key: string, isTicked: boolean) => change(key, () => ({ isTicked })),
    add: () => {
      if (busy || rows === null) return;
      const row = newRow(newId);
      show([...rows, row]);
      setFocusKey(row.key);
      setTouchedKey(row.key);
    },
    save: () => void save(),
    back: () => void navigate({ to: SETUP_BUSINESS_PATH, search: { businessId } }),
    finishLater: () => {
      dropKept(client, businessId);
      void navigate({ to: "/" });
    },
  } as const;
}

export type SetupJobTypesState = ReturnType<typeof useSetupJobTypes>;
