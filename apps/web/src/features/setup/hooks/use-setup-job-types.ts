// Setup step 2's state (B285): the job types read, the typed rows, and Continue (one at a time).
// The business is the search's `businessId` (or the only one) with `business.manage` (B291):
// display only, the API checks. B300: with `team.manage` (display only) the owner's percent column, read
// with the job types (one retry asks both) and the business default for the info line.
import {
  confirmGetStartedSetup,
  getBusinessSplit,
  listJobTypePercents,
  listJobTypes,
  valueOrThrow,
} from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import { useBusinesses, useOnce, withinLimit } from "../../auth";
import {
  type JobTypeRow,
  type Lines,
  newRow,
  type RowText,
  rowsOf,
  saveJobTypes,
} from "../job-types-steps";
import { SETUP_INVITE_PATH, type SetupSearch, setupBusiness } from "../setup-steps";

/** How long Continue waits for the confirm, so that a hung call holds no page. */
const CONFIRM_LIMIT_MS = 5 * 1000;

const newId = () => crypto.randomUUID();

export function useSetupJobTypes() {
  const wanted = (useSearch({ strict: false }) as SetupSearch).businessId;
  const businesses = useBusinesses();
  const businessId = setupBusiness(businesses, wanted, "business.manage");
  const withShare = businessId !== null && Boolean(businesses[businessId]?.includes("team.manage"));
  const navigate = useNavigate();
  const read = useQuery({
    queryKey: ["setup", "job-types", businessId, withShare],
    queryFn: async () => {
      // `enabled` keeps this from running without a business; the guard tells the types.
      if (businessId === null) throw new Error("No business to read job types for");
      const query = { query: { businessId } };
      const [list, percents] = await Promise.all([
        getApi().call(listJobTypes, query),
        withShare ? getApi().call(listJobTypePercents, query) : null,
      ]);
      return rowsOf(valueOrThrow(list).jobTypes, percents ? valueOrThrow(percents).percents : []);
    },
    enabled: businessId !== null,
    staleTime: 0,
    gcTime: 0,
  });
  // A failed split read only drops the number from the info line.
  const split = useQuery({
    queryKey: ["setup", "split", businessId],
    queryFn: async () => {
      if (businessId === null) throw new Error("No business to read the split for");
      return valueOrThrow(await getApi().call(getBusinessSplit, { params: { businessId } }));
    },
    enabled: withShare,
    staleTime: 0,
    gcTime: 0,
  });
  const [rows, setRows] = useState<JobTypeRow[] | null>(null);
  // Rows start from the first answer, set during render so no empty table flashes.
  if (rows === null && read.data) setRows(read.data);
  const [lines, setLines] = useState<Lines>({});
  const [error, setError] = useState<TextKey | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const { busy, once } = useOnce();

  const change = (key: string, field: keyof RowText, value: string) =>
    setRows((current) =>
      (current ?? []).map((row) =>
        row.key === key ? { ...row, typed: { ...row.typed, [field]: value } } : row,
      ),
    );

  const add = () => {
    const row = newRow(newId);
    setRows((current) => [...(current ?? []), row]);
    setFocusKey(row.key);
  };

  const save = () =>
    once(async () => {
      if (rows === null || businessId === null) return;
      const result = await saveJobTypes(getApi(), businessId, rows);
      // Saved rows keep their answer (maybe a new id), so a retry sends only the rest.
      setRows((current) =>
        (current ?? []).map((row) => {
          const saved = result.saved[row.key];
          return saved ? { ...row, saved } : row;
        }),
      );
      const { outcome } = result;
      setLines(outcome.kind === "lines" ? outcome.lines : {});
      setError(outcome.kind === "error" ? outcome.error : null);
      if (outcome.kind !== "done") return;
      // B488: Continue counts as checked even with nothing changed. A failure or no answer is
      // ignored on purpose: it only leaves the step open in Get started.
      const confirm = getApi().call(confirmGetStartedSetup, { body: { businessId } });
      await withinLimit(confirm, CONFIRM_LIMIT_MS).catch(() => null);
      await navigate({ to: SETUP_INVITE_PATH, search: { businessId } });
    });

  return {
    businessId,
    loading: read.isPending && businessId !== null,
    failed: read.isError,
    retry: () => void read.refetch(),
    rows: rows ?? [],
    withShare,
    defaultPercent: split.data?.split.defaultTechPercent ?? null,
    lines,
    error,
    busy,
    focusKey,
    change,
    add,
    save,
  };
}
